/**
 * SSR smoke check for the reading pipeline (not a test runner — a verification
 * harness for the reading-defect repair).
 *
 * Renders <ReaderView> server-side with Sefaria-like raw strings covering the
 * reported failure modes (escaped tags, footnotes, XSS, niqqud, mixed bidi),
 * exactly as src/app/read/[book]/[chapter]/page.tsx does, then asserts on the
 * resulting HTML string. Exits non-zero on the first failed assertion.
 *
 * Run: npx tsx scripts/ssr-reader-smoke.tsx
 */
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { ReaderView } from "../src/components/reader/ReaderView";
import { normalizeSefariaHtml, detectDir, htmlToPlainText } from "../src/lib/content";

const rawVerses = [
  {
    n: 1,
    // Escaped HTML (single level) — the reported "raw tags in Hebrew text" class.
    he: "בְּרֵאשִׁ֖ית &lt;b&gt;בָּרָ֣א&lt;/b&gt; אֱלֹהִ֑ים",
    en: "In the beginning &lt;b&gt;God&lt;/b&gt; created&amp;hellip; &quot;heaven&quot; &amp; earth",
  },
  {
    n: 2,
    // Double-encoded markup.
    he: "וְהָאָ֗רֶץ הָיְתָ֥ה תֹ֨הוּ֙ &amp;lt;i&amp;gt;וָבֹ֔הוּ&amp;lt;/i&amp;gt;",
    en: "and the earth was &amp;lt;i&amp;gt;formless&amp;lt;/i&amp;gt; and void",
  },
  {
    n: 3,
    // Footnote scaffolding must vanish (incl. newlines inside the footnote body).
    he: 'וַיֹּ֥אמֶר אֱלֹהִ֖ים &lt;sup class="footnote-marker"&gt;7&lt;/sup&gt;&lt;i class="footnote"&gt;note\nwith newline&lt;/i&gt; יְהִ֣י א֑וֹר',
    en: "And God said, let there be light.",
  },
  {
    n: 4,
    // XSS attempts must be neutralized.
    he: "רַע &lt;script&gt;alert(1)&lt;/script&gt;טֹוב",
    en: 'safe &lt;img src=x onerror=alert(1)&gt;text &lt;a href="javascript:alert(1)"&gt;bad link&lt;/a&gt; &lt;a href="https://www.sefaria.org/Genesis.1"&gt;good link&lt;/a&gt;',
  },
  {
    n: 5,
    // Plain text with a literal less-than and an ampersand.
    he: "2 < 3 & 4 > 1",
    en: "2 < 3 & 4 > 1",
  },
];

const verses = rawVerses.map((v) => ({
  n: v.n,
  heHtml: normalizeSefariaHtml(v.he),
  enHtml: normalizeSefariaHtml(v.en),
  heDir: detectDir(v.he, "rtl"),
  enDir: detectDir(v.en, "ltr"),
}));

const html = renderToString(
  createElement(ReaderView, { book: "Genesis", chapter: "1", label: "Sáng Thế Ký", heTitle: "בראשית", verses }),
);

let failures = 0;
function check(name: string, ok: boolean) {
  if (ok) console.log(`  ✓ ${name}`);
  else {
    failures += 1;
    console.error(`  ✗ ${name}`);
  }
}

console.log("SSR smoke assertions:");
check("no raw <script> in output", !html.includes("<script>alert"));
check("no raw 'onerror' handler", !/onerror=/i.test(html));
check("no javascript: URL", !html.includes("javascript:"));
check("escaped <b> decoded to real markup (<b>בָּרָ֣א</b>)", html.includes("<b>בָּרָ֣א</b>"));
check("no visible '&lt;b&gt;' text", !html.includes("&lt;b&gt;"));
check("double-encoded <i> decoded & kept", html.includes("<i>וָבֹ֔הוּ</i>"));
check("footnote marker dropped", !html.includes("footnote-marker"));
check("footnote body (newline) dropped", !html.includes("with newline") && !html.includes("note\n"));
check("niqqud preserved", html.includes("בְּרֵאשִׁ֖ית"));
check("niqqud+cantillation in mixed line preserved", html.includes("בָּרָ֣א"));
check("hebrew paragraph is dir=rtl lang=he", /<p class="verse-he" dir="rtl" lang="he"/.test(html));
check("english paragraph lang=en", /<p class="verse-en" dir="ltr" lang="en"/.test(html));
check("ampersand entity decoded once (&hellip; → …)", html.includes("…"));
check("literal less-than preserved as text", html.includes("2 &lt; 3 &amp; 4 &gt; 1"));
check("javascript: link href dropped but text kept", html.includes("bad link"));
check("https link kept with rel noopener", html.includes('href="https://www.sefaria.org/Genesis.1"') && html.includes("noopener"));
check("verse ids preserved for anchor links", html.includes('id="v5"'));

// Direction detection sanity on the raw (pre-render) strings.
check("detectDir: Hebrew-dominant → rtl", detectDir("בְּרֵאשִׁית בָּרָא אֱלֹהִים") === "rtl");
check("detectDir: Latin-dominant → ltr", detectDir("In the beginning God created") === "ltr");
check("detectDir: Hebrew+digits → rtl", detectDir("בראשית 1:1") === "rtl");
check("plain-text projection strips tags", htmlToPlainText(normalizeSefariaHtml("<b>שלום</b> world")) === "שלום world");

if (failures > 0) {
  console.error(`\n${failures} assertion(s) failed`);
  process.exit(1);
}
console.log("\nAll SSR smoke assertions passed.");
