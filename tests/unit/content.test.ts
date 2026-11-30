import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  decodeEntitiesOnce,
  detectDir,
  htmlToPlainText,
  normalizeSefariaHtml,
  normalizeSefariaText,
} from "@/lib/content";

describe("decodeEntitiesOnce", () => {
  it("decodes named entities", () => {
    expect(decodeEntitiesOnce("AT&amp;T &lt;tag&gt; &quot;q&quot;")).toBe('AT&T <tag> "q"');
  });
  it("decodes decimal and hex numeric entities", () => {
    expect(decodeEntitiesOnce("&#65;&#x42;&#x5d0;")).toBe("ABא");
  });
  it("leaves unknown entities untouched", () => {
    expect(decodeEntitiesOnce("&bogusentity;")).toBe("&bogusentity;");
  });
  it("does not decode a lone ampersand", () => {
    expect(decodeEntitiesOnce("a & b")).toBe("a & b");
  });
});

describe("decodeEntities (loop-until-stable)", () => {
  it("double-decodes double-encoded input, capped", () => {
    expect(decodeEntities("&amp;lt;b&amp;gt;")).toBe("<b>");
  });
  it("is stable for already-decoded input", () => {
    expect(decodeEntities("a & b < c")).toBe("a & b < c");
  });
  it("never amplifies beyond the cap", () => {
    // 4 levels of encoding — the 3-pass cap leaves one level encoded, as literal text.
    expect(decodeEntities("&amp;amp;amp;lt;", 3)).toBe("&lt;");
  });
});

describe("normalizeSefariaHtml — well-formed input", () => {
  it("passes plain text through", () => {
    expect(normalizeSefariaHtml("In the beginning")).toBe("In the beginning");
  });
  it("keeps allowed inline emphasis", () => {
    expect(normalizeSefariaHtml("<b>bold</b> <em>em</em>")).toBe("<b>bold</b> <em>em</em>");
  });
  it("keeps dir and lang attributes (bidi requirement)", () => {
    expect(normalizeSefariaHtml('<span dir="rtl" lang="he">אב</span>')).toBe(
      '<span dir="rtl" lang="he">אב</span>',
    );
  });
  it("keeps safe links, adds rel/target", () => {
    const out = normalizeSefariaHtml('<a href="https://www.sefaria.org/Genesis.1.1">Gen 1:1</a>');
    expect(out).toContain('href="https://www.sefaria.org/Genesis.1.1"');
    expect(out).toContain('rel="noopener noreferrer"');
  });
  it("keeps lists, blockquote, paragraphs and line breaks", () => {
    const out = normalizeSefariaHtml("<ul><li>one</li><li>two</li></ul><blockquote>q</blockquote><p>para</p>");
    expect(out).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(out).toContain("<blockquote>q</blockquote>");
    expect(out).toContain("<p>para</p>");
  });
});

describe("normalizeSefariaHtml — escaped/double-encoded input (the reported defect)", () => {
  it("renders single-escaped HTML as markup, not literal tags", () => {
    expect(normalizeSefariaHtml("&lt;b&gt;bold&lt;/b&gt;")).toBe("<b>bold</b>");
  });
  it("renders double-encoded HTML as markup, not literal tags", () => {
    expect(normalizeSefariaHtml("&amp;lt;b&amp;gt;bold&amp;lt;/b&amp;gt;")).toBe("<b>bold</b>");
  });
  it("decodes escaped ampersands", () => {
    expect(htmlToPlainText(normalizeSefariaHtml("AT&amp;T"))).toBe("AT&T");
  });
  it("decodes nbsp and thinsp to spaces", () => {
    expect(htmlToPlainText(normalizeSefariaHtml("a&nbsp;b&thinsp;c"))).toBe("a b c");
  });
  it("keeps literal less-than that is not a tag", () => {
    expect(htmlToPlainText(normalizeSefariaHtml("2 < 3 and 4 > 1"))).toBe("2 < 3 and 4 > 1");
  });
});

describe("normalizeSefariaHtml — footnotes (dropped as before)", () => {
  it("drops <sup class=footnote-marker> with content", () => {
    expect(normalizeSefariaHtml('In<sup class="footnote-marker">3</sup> the beginning')).toBe(
      "In the beginning",
    );
  });
  it("drops <i class=footnote> even with newlines inside", () => {
    const raw = "text <i class=\"footnote\">line one\nline two <b>bold</b></i> after";
    expect(normalizeSefariaHtml(raw)).toBe("text  after");
  });
  it("drops legacy <sup class=footnote-notation>", () => {
    expect(normalizeSefariaHtml('x<sup class="footnote-notation">*</sup>y')).toBe("xy");
  });
});

describe("normalizeSefariaHtml — hostile input (XSS)", () => {
  it("removes script tags and their contents", () => {
    expect(normalizeSefariaHtml('<script>alert("xss")</script>hello')).toBe("hello");
  });
  it("removes event handler attributes", () => {
    const out = normalizeSefariaHtml('<b onclick="alert(1)">hi</b>');
    expect(out).not.toContain("onclick");
    expect(out).toContain("<b>hi</b>");
  });
  it("removes javascript: URLs", () => {
    const out = normalizeSefariaHtml('<a href="javascript:alert(1)">x</a>');
    expect(out).not.toContain("javascript:");
  });
  it("removes img/onerror (img not allowlisted)", () => {
    expect(normalizeSefariaHtml('<img src=x onerror=alert(1)>ok')).toBe("ok");
  });
  it("neutralizes SVG/data vectors", () => {
    const out = normalizeSefariaHtml('<svg><script>alert(1)</script></svg>safe');
    expect(out).not.toContain("<script");
    expect(out).toContain("safe");
  });
  it("strips iframes entirely", () => {
    expect(normalizeSefariaHtml('<iframe src="https://evil.example"></iframe>ok')).toBe("ok");
  });
});

describe("Hebrew text fidelity", () => {
  const niqqud = "בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים"; // Genesis 1:1 with niqqud + cantillation
  it("preserves niqqud and cantillation marks exactly (NFC)", () => {
    expect(htmlToPlainText(normalizeSefariaHtml(niqqud))).toBe(niqqud.normalize("NFC"));
  });
  it("preserves mixed Hebrew/Latin order within a sentence", () => {
    expect(htmlToPlainText(normalizeSefariaHtml("בראשית Genesis 1:1"))).toBe("בראשית Genesis 1:1");
  });
  it("keeps Hebrew punctuation entities (U+05BE maqaf)", () => {
    expect(htmlToPlainText(normalizeSefariaHtml("&#1470;"))).toBe("\u05BE");
  });
});

describe("normalizeSefariaText (plain projection)", () => {
  it("strips all markup and decodes entities", () => {
    expect(normalizeSefariaText("<b>In</b> &lt;em&gt;the&lt;/em&gt; &amp; beginning")).toBe(
      "In the & beginning",
    );
  });
  it("collapses whitespace for JSON-LD/snippets", () => {
    expect(normalizeSefariaText("a\n\n   b\t c")).toBe("a b c");
  });
  it("returns empty string for empty input", () => {
    expect(normalizeSefariaText("")).toBe("");
    expect(normalizeSefariaText(null)).toBe("");
  });
});

describe("detectDir", () => {
  it("detects Hebrew-dominant text as RTL", () => {
    expect(detectDir("בְּרֵאשִׁית בָּרָא")).toBe("rtl");
  });
  it("detects Latin text as LTR", () => {
    expect(detectDir("In the beginning")).toBe("ltr");
  });
  it("Hebrew with inline numbers stays RTL", () => {
    expect(detectDir("בראשית 1:1")).toBe("rtl");
  });
  it("Latin with Hebrew citation stays LTR when Latin dominates", () => {
    expect(detectDir("Genesis chapter one — בראשית bara")).toBe("ltr");
  });
  it("falls back for direction-neutral input", () => {
    expect(detectDir("123 — 456", "rtl")).toBe("rtl");
    expect(detectDir("123 — 456")).toBe("ltr");
  });
});
