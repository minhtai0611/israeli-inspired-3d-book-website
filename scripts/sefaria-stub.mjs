/**
 * Local Sefaria API stub for offline builds (the dev sandbox cannot reach
 * sefaria.org). Serves realistic — deliberately messy — payloads so the full
 * prerender pipeline (getText → flatten → normalizeSefariaHtml) executes.
 *
 * Usage: node scripts/sefaria-stub.mjs [port]   (default 8899)
 * Then: SEFARIA_BASE_URL=http://127.0.0.1:8899/api npm run build
 *
 * NOT deployed; not a test fixture of record — just a dev harness.
 */
import http from "node:http";

const port = Number(process.argv[2] ?? 8899);

const versesHe = Array.from({ length: 31 }, (_, i) => {
  const n = i + 1;
  if (n === 1) return 'בְּרֵאשִׁ֖ית &lt;b&gt;בָּרָ֣א&lt;/b&gt; אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃';
  if (n === 2) return "וְהָאָ֗רֶץ הָיְתָ֥ה תֹ֨הוּ֙ &amp;lt;i&amp;gt;וָבֹ֔הוּ&amp;lt;/i&amp;gt; וְחֹ֖שֶׁךְ עַל־פְּנֵ֣י תְה֑וֹם";
  if (n === 3) return `וַיֹּ֥אמֶר אֱלֹהִ֖ים יְהִ֣י א֑וֹר <sup class="footnote-marker">7</sup><i class="footnote">note with\na newline inside</i>וַיְהִי־אֽוֹר׃`;
  if (n === 4) return "וַיַּ֧רְא אֱלֹהִ֛ים אֶת־הָא֖וֹר כִּי־ט֑וֹב &amp;mdash; 1:1 &lt; 2";
  if (n === 5) return "Mixed &amp; דוגמה Genesis 1:5 6:35 — סוֹף פָּסוּק \u05c3";
  return `וַיַּ֥רְא אֱלֹהִ֖ים כִּי־ט֑וֹב וַיְהִי־עֶ֥רֶב וַיְהִי־בֹֽקֶר <b>יוֹם</b> ${n}׃`;
});

const versesEn = Array.from({ length: 31 }, (_, i) => {
  const n = i + 1;
  if (n === 1) return "In the beginning &lt;b&gt;God&lt;/b&gt; created the heaven &amp; the earth.";
  if (n === 2) return "and the earth was &amp;lt;i&amp;gt;formless&amp;lt;/i&amp;gt; and void, with darkness over the deep";
  if (n === 3) return 'And God said, let there be light;<sup class="footnote-marker">7</sup><i class="footnote">note with\na newline inside</i> and there was light.';
  if (n === 4) return "God saw that the light was good — 1:4 < 2 & 3 > 1";
  if (n === 5) return "AT&amp;T &amp;hellip; mixed line with עברית 1:5 inside";
  return `And God saw that it was good. Day ${n}.`;
});

function textPayload(ref) {
  const m = ref.match(/^(.+?)[_ ](\d+[ab]?|Introduction.*?)$/i);
  const title = m ? m[1] : ref.split(/[_ ]/)[0];
  const chapter = m ? m[2] : "1";
  const canonical = `${title} ${chapter}`;
  return {
    ref: canonical,
    heRef: `${title} ${chapter}`,
    book: title,
    heTitle: title,
    text: versesEn,
    he: versesHe,
    next: null,
    prev: null,
    sectionNames: ["Chapter"],
    lengths: [50],
    categories: ["Tanakh"],
    primary_category: "Tanakh",
    indexTitle: title,
    heIndexTitle: title,
    sectionRef: canonical,
    heSectionRef: canonical,
    versionTitle: "Stub",
  };
}

const indexTree = [
  {
    category: "Tanakh",
    contents: [
      { title: "Genesis", heTitle: "בראשית", categories: ["Tanakh"], enShortDesc: "First book of the Torah" },
      { title: "Exodus", heTitle: "שמות", categories: ["Tanakh"], enShortDesc: "Second book" },
      { title: "Psalms", heTitle: "תהילים", categories: ["Tanakh"], enShortDesc: "Songs" },
      { title: "Song of Songs", heTitle: "שיר השירים", categories: ["Tanakh"], enShortDesc: "Shir haShirim" },
      { title: "Pirkei Avot", heTitle: "פרקי אבות", categories: ["Mishnah"], enShortDesc: "Ethics of the Fathers" },
    ],
  },
];

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  const path = decodeURIComponent(url.pathname);
  const json = (code, obj) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(obj));
  };

  if (path === "/api/index") return json(200, indexTree);
  if (path.startsWith("/api/calendars/")) return json(200, { date: "2026-11-30", timezone: "UTC", calendar_items: [] });
  if (path.startsWith("/api/texts/")) {
    const ref = path.slice("/api/texts/".length);
    return json(200, textPayload(ref));
  }
  if (path.startsWith("/api/v2/raw/index/")) {
    const title = path.slice("/api/v2/raw/index/".length).replace(/_/g, " ");
    return json(200, {
      title,
      heTitle: title,
      categories: ["Tanakh"],
      enShortDesc: "Stub book",
      authors: [{ en: "Stub" }],
      sectionNames: ["Chapter"],
      lengths: [50],
      schema: { lengths: [50], addressTypes: ["Perek"] },
    });
  }
  if (path.startsWith("/api/search-wrapper")) return json(200, { total: 0, hits: [] });
  if (path.startsWith("/api/links/")) return json(200, []);
  if (path.startsWith("/api/related/")) return json(200, { media: [] });
  return json(404, { error: `stub: no route for ${path}` });
});

server.listen(port, "127.0.0.1", () => console.log(`sefaria-stub listening on 127.0.0.1:${port}`));
