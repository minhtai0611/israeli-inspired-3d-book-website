/**
 * Content normalization & safe rendering pipeline for Sefaria book text.
 *
 * Why this module exists
 * ----------------------
 * Sefaria serves book text as *HTML-ish strings* with no single guaranteed
 * shape across the corpus:
 *
 *   1. Plain text:                    "In the beginning..."
 *   2. Inline markup:                 "<b>In the beginning</b> <i>…</i>"
 *   3. Escaped (single-encoded) HTML: "&lt;b&gt;In the beginning&lt;/b&gt;"
 *   4. Double-encoded HTML:           "&amp;lt;b&amp;gt;In the beginning&amp;lt;/b&amp;gt;"
 *   5. Footnote scaffolding:          "<sup class=\"footnote-marker\">3</sup><i class=\"footnote\">…</i>"
 *   6. Named/numeric entities:        "AT&amp;T", "&nbsp;", "&thinsp;", "&#1470;"
 *
 * The old pipeline (cleanText) ran a regex tag-stripper that could not see
 * cases 3/4/5-with-newlines — so raw tags leaked into the reading UI, the
 * exact defect reported in the Android app.
 *
 * What this module does, in order:
 *   1. Unicode-normalize (NFC — preserves Hebrew niqqud/cantillation marks)
 *      and normalize line endings.
 *   2. Decode HTML entities in a loop until the string is stable (max 3
 *      passes). Single pass handles cases 3/6; the extra passes handle case 4.
 *      Decoding *before* sanitizing is safe because every decoded `<` still
 *      has to survive the allowlist sanitizer below before it can render.
 *      The 3-pass cap means genuinely-literal "&amp;amp;…" text can never be
 *      amplified forever.
 *   3. Parse + sanitize with a real HTML parser (sanitize-html) against an
 *      explicit allowlist: no <script>/<style>/<iframe>/<object>, no event
 *      handlers, only href/http(s)/mailto links, footnote scaffolding dropped.
 *      Output is an HTML string that is *safe* to inject via
 *      dangerouslySetInnerHTML.
 *   4. Derive a plain-text projection (for JSON-LD, search snippets, copy).
 *   5. Detect paragraph direction per block for correct RTL/LTR rendering.
 *
 * Never strips tags with regular expressions. Literal text such as "a < b"
 * survives because the parser treats a bare "<" as text.
 */
import sanitizeHtml from "sanitize-html";

/* ------------------------------------------------------------------ *
 * 1. Unicode / line-ending normalization
 * ------------------------------------------------------------------ */

function normalizeUnicode(raw: string): string {
  // \r\n / \r → \n first so downstream regexes/parsers see one line ending.
  // NFC keeps combining marks (Hebrew niqqud U+05B0–U+05BC etc.) composed —
  // never strip these; Hebrew text must remain bit-identical apart from
  // what the sanitizer deliberately removes.
  return raw.replace(/\r\n?/g, "\n").normalize("NFC");
}

/* ------------------------------------------------------------------ *
 * 2. Entity decoding — loop-until-stable, hard-capped
 * ------------------------------------------------------------------ */

const NAMED_ENTITIES: Record<string, string> = {
  // XML/HTML required
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  // Spaces / typography (common in Sefaria)
  nbsp: " ", thinsp: " ", ensp: " ", emsp: " ", hairsp: " ", zwnj: "‌", zwj: "‍",
  hellip: "…", mdash: "—", ndash: "–", minus: "−", bull: "•", middot: "·",
  lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
  lsaquo: "‹", rsaquo: "›", laquo: "«", raquo: "»",
  iexcl: "¡", iquest: "¿", sect: "§", para: "¶", dagger: "†", Dagger: "‡",
  trade: "™", copy: "©", reg: "®", deg: "°", plusmn: "±", times: "×", divide: "÷",
  frac12: "½", frac14: "¼", frac34: "¾", micro: "µ", yen: "¥", cent: "¢", pound: "£", euro: "€",
  // Latin-1 supplement letters that appear in English translations
  szlig: "ß",
  agrave: "à", aacute: "á", acirc: "â", atilde: "ã", auml: "ä", aring: "å", aelig: "æ",
  ccedil: "ç",
  egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  igrave: "ì", iacute: "í", icirc: "î", iuml: "ï",
  ntilde: "ñ",
  ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ouml: "ö", oslash: "ø",
  ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü",
  yacute: "ý", yuml: "ÿ",
  Agrave: "À", Aacute: "Á", Acirc: "Â", Atilde: "Ã", Auml: "Ä", Aring: "Å", AElig: "Æ",
  Ccedil: "Ç",
  Egrave: "È", Eacute: "É", Ecirc: "Ê", Euml: "Ë",
  Igrave: "Ì", Iacute: "Í", Icirc: "Î", Iuml: "Ï",
  Ntilde: "Ñ",
  Ograve: "Ò", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Ouml: "Ö", Oslash: "Ø",
  Ugrave: "Ù", Uacute: "Ú", Ucirc: "Û", Uuml: "Ü",
  Yacute: "Ý",
  // Greek
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ", lambda: "λ",
  mu: "μ", pi: "π", sigma: "σ", phi: "φ", omega: "ω",
  Alpha: "Α", Beta: "Β", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ",
  Pi: "Π", Sigma: "Σ", Phi: "Φ", Omega: "Ω",
};

const ENTITY_RE = /&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g;

/** Decode one pass of HTML entities (named table above + decimal/hex numeric). */
export function decodeEntitiesOnce(input: string): string {
  return input.replace(ENTITY_RE, (match, body: string) => {
    if (body.startsWith("#x") || body.startsWith("#X")) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) && code > 0 ? safeFromCodePoint(code, match) : match;
    }
    if (body.startsWith("#")) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 ? safeFromCodePoint(code, match) : match;
    }
    const named = NAMED_ENTITIES[body];
    return named ?? match;
  });
}

function safeFromCodePoint(code: number, fallback: string): string {
  // Reject control chars (except none needed here — nbsp is already named and
  // 0x20 is printable) and lone surrogates; keep everything else including
  // Hebrew niqqud and cantillation.
  if (code < 0x20 && code !== 0x09 && code !== 0x0a) return fallback;
  try {
    return String.fromCodePoint(code);
  } catch {
    return fallback;
  }
}

/**
 * Decode until the string stops changing (or after `maxPasses`). Three passes
 * cover plain text + single-escaped HTML + double-encoded HTML, which is the
 * realistic ceiling for Sefaria content; anything beyond that is left as
 * literal text instead of being amplified.
 */
export function decodeEntities(input: string, maxPasses = 3): string {
  let current = input;
  for (let i = 0; i < maxPasses; i++) {
    const next = decodeEntitiesOnce(current);
    if (next === current) break;
    current = next;
  }
  return current;
}

/* ------------------------------------------------------------------ *
 * 3. Sanitize → safe HTML string
 * ------------------------------------------------------------------ */

const ALLOWED_TAGS = [
  // Structure
  "p", "br", "hr", "div",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "ul", "ol", "li", "blockquote", "cite", "q",
  // Emphasis / inline semantics
  "b", "i", "em", "strong", "u", "s", "del", "ins",
  "sub", "sup", "small", "big", "span", "abbr",
  // Links
  "a",
] as const;

/** Attributes allowed on every element — bidi control + human-readable metadata. */
const GLOBAL_ATTRS = ["dir", "lang", "title", "class", "aria-label", "role"];

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [...ALLOWED_TAGS],
  allowedAttributes: {
    ...Object.fromEntries(ALLOWED_TAGS.map((t) => [t, [...GLOBAL_ATTRS]])),
    a: [...GLOBAL_ATTRS, "href", "rel", "target"],
  },
  // Only web links; explicitly no javascript:/data:/vbscript:.
  allowedSchemes: ["https", "http", "mailto"],
  allowProtocolRelative: false,
  // Footnote scaffolding (modern + legacy markers) is dropped entirely —
  // the commentary drawer is the product surface for that material.
  exclusiveFilter(frame) {
    const cls = String(frame.attribs?.class ?? "");
    if (frame.tag === "sup" && /footnote/i.test(cls)) return true; // drop
    if (frame.tag === "i" && /footnote/i.test(cls)) return true; // drop
    if (frame.tag === "span" && /footnote/i.test(cls)) return true; // drop
    return false;
  },
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...attribs,
        // Safe external behavior everywhere; opens outside the Android
        // WebView as the system browser via Capacitor's default handling.
        rel: "noopener noreferrer",
        target: "_blank",
      },
    }),
  },
  // script/style/textarea/option contents are discarded by default
  // (sanitize-html `nonTextTags`); make that explicit for the audit.
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed"],
  disallowedTagsMode: "discard",
};

/**
 * Normalize one raw Sefaria content string into sanitized, render-safe HTML.
 * The returned string may be injected with dangerouslySetInnerHTML.
 */
export function normalizeSefariaHtml(raw: string | null | undefined): string {
  if (!raw) return "";
  const normalized = normalizeUnicode(raw);
  const decoded = decodeEntities(normalized);
  const sanitized = sanitizeHtml(decoded, SANITIZE_OPTIONS);
  return sanitized
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* ------------------------------------------------------------------ *
 * 4. Plain-text projection (JSON-LD, search snippets, copy fallback)
 * ------------------------------------------------------------------ */

/** Strip ALL markup via the parser (never regex) and decode entities once more for display. */
export function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return "";
  const stripped = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} });
  return decodeEntitiesOnce(stripped)
    .replace(/\s+/g, " ")
    .trim();
}

/** Raw Sefaria string → clean plain text. Convenience wrapper for callers that never need HTML. */
export function normalizeSefariaText(raw: string | null | undefined): string {
  if (!raw) return "";
  return htmlToPlainText(normalizeSefariaHtml(raw));
}

/* ------------------------------------------------------------------ *
 * 5. Direction detection
 * ------------------------------------------------------------------ */

// Hebrew block, Hebrew presentation forms, Arabic block.
const RTL_RE = /[\u0590-\u05FF\uFB1D-\uFB4F\u0600-\u06FF]/g;
const LTR_RE = /[A-Za-z]/g;

export type ContentDir = "rtl" | "ltr";

/**
 * Decide paragraph direction from its own characters (first-strong-ish
 * heuristic, weighted by count): any Hebrew letter makes the block RTL;
 * pure Latin/digits stays LTR; ties and direction-neutral-only input fall
 * back to `fallback`. Mixed sentences keep the UBA word order intact either
 * way because `dir` sets only the paragraph level.
 */
export function detectDir(text: string, fallback: ContentDir = "ltr"): ContentDir {
  const plain = htmlToPlainText(text);
  const rtl = (plain.match(RTL_RE) ?? []).length;
  const ltr = (plain.match(LTR_RE) ?? []).length;
  if (rtl === 0 && ltr === 0) return fallback;
  return rtl >= ltr ? "rtl" : "ltr";
}
