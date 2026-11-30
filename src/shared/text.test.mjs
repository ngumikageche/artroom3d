import assert from "node:assert/strict";
import { test } from "node:test";
import { clipDescription, clipWords, cssUrl, escapeHtml, escapeRegExp, formatList, formatPrice, paragraphText, safeHttpUrl, safeJson, slugify, stripHtml, whatsappDigits, withScheme } from "./text.mjs";

test("slugify matches the slugs RegEx makes", () => {
  assert.equal(slugify("TABS & CAPS"), "tabs-caps");
  assert.equal(slugify("IVERMECTIN 6MG 10`S(IVERKOT)"), "ivermectin-6mg-10-s-iverkot");
  assert.equal(slugify("  Cold, Flu & Cough "), "cold-flu-cough");
  assert.equal(slugify(null), "");
});

test("a title is cut at a whole word, never mid-word", () => {
  const cut = clipWords("Online Pharmacy – Medicines & Health Products | Pharma and Allied", 60);
  assert.ok(cut.length <= 60);
  assert.equal(cut, "Online Pharmacy – Medicines & Health Products | Pharma and");
  assert.equal(clipWords("short", 60), "short");
});

test("a description ends at a sentence when one ends late enough, else with an ellipsis", () => {
  const sentence = `${"word ".repeat(24)}ends here. And then a second sentence that runs past the limit by quite a way.`;
  assert.ok(clipDescription(sentence, 158).endsWith("ends here."));
  const run = "word ".repeat(60).trim();
  const clipped = clipDescription(run, 158);
  assert.ok(clipped.length <= 158);
  assert.ok(clipped.endsWith("…"));
  assert.equal(clipDescription("Short one.", 158), "Short one.");
});

test("prices are written the way the shop writes them", () => {
  assert.equal(formatPrice(2500, "KES"), "KSh 2,500");
  assert.equal(formatPrice(12.5, "KES"), "KSh 12.50");
  assert.equal(formatPrice("60000"), "KSh 60,000");
  assert.equal(formatPrice(10, "XYZ"), "XYZ 10");
  assert.equal(formatPrice("abc"), "");
});

test("text printed into HTML cannot become markup", () => {
  assert.equal(escapeHtml(`<a href="x" onclick='y'>&</a>`), "&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
});

test("JSON written into a script element cannot close it", () => {
  const out = safeJson({ name: "</script><script>alert(1)</script>", amp: "a&b" });
  assert.ok(!out.includes("</script>"));
  assert.ok(!out.includes("<"));
  assert.deepEqual(JSON.parse(out), { name: "</script><script>alert(1)</script>", amp: "a&b" });
  // U+2028 is valid JSON and a line terminator in older JavaScript.
  assert.ok(!safeJson({ a: String.fromCharCode(0x2028) }).includes(String.fromCharCode(0x2028)));
});

test("only http(s) addresses are links", () => {
  assert.equal(safeHttpUrl("https://example.com/a.jpg"), "https://example.com/a.jpg");
  assert.equal(safeHttpUrl("javascript:alert(1)"), "");
  assert.equal(safeHttpUrl("data:image/png;base64,AAAA"), "");
  assert.equal(safeHttpUrl("#"), "");
  assert.equal(safeHttpUrl(""), "");
});

test("a scheme typed without its slashes is repaired, not doubled", () => {
  assert.equal(withScheme("https:www.facebook.com/shop"), "https://www.facebook.com/shop");
  assert.equal(withScheme("instagram.com/shop"), "https://instagram.com/shop");
  assert.equal(withScheme(""), "");
});

test("a WhatsApp number is put in international form", () => {
  assert.equal(whatsappDigits("0740 123 456"), "254740123456");
  assert.equal(whatsappDigits("+255 700 111 222"), "255700111222");
  assert.equal(whatsappDigits("12"), "");
});

test("stripHtml and formatList", () => {
  assert.equal(stripHtml("<p>Hello <b>there</b></p><script>x()</script>"), "Hello there");
  assert.equal(formatList(["a", "b", "c"]), "a, b and c");
  assert.equal(formatList(["a"]), "a");
});

test("an address written into CSS cannot end the string it is written in", () => {
  const hostile = 'https://img.example/a.jpg");position:fixed;inset:0;x:url("';
  const written = cssUrl(hostile);
  assert.ok(!/["'()\s\\]/.test(written));
  assert.equal(decodeURIComponent(written), hostile);
  assert.equal(cssUrl("https://img.example/a%20b.jpg"), "https://img.example/a%20b.jpg");
});

test("text used in a pattern is matched as itself", () => {
  assert.ok(new RegExp(escapeRegExp("Kenya (East")).test("in Kenya (East Africa"));
  assert.ok(!new RegExp(`^${escapeRegExp("a.c")}$`).test("abc"));
  assert.ok(new RegExp(`^${escapeRegExp("[x]{2}+?*^$|\\")}$`).test("[x]{2}+?*^$|\\"));
});

test("markup that never closes is not searched over and over", () => {
  const started = Date.now();
  stripHtml("<".repeat(400000));
  stripHtml("<script ".repeat(50000));
  stripHtml(`<${"a".repeat(90000)}`);
  stripHtml("<a".repeat(50000));
  assert.ok(Date.now() - started < 1500, `took ${Date.now() - started} ms`);
  // And what it is for still works.
  assert.equal(stripHtml("<p>One</p><script>var x = '<b>';</script><STYLE>p{}</STYLE><p>two &amp; three</p>"), "One two & three");
  assert.equal(stripHtml("before <script>never closed"), "before never closed");
});

test("an article keeps its paragraphs and loses its markup", () => {
  assert.equal(paragraphText("<p>Para one.</p>\n\n<p>Para <b>two</b>.</p>\nLine three"), "Para one.\n\nPara two.\n\nLine three");
  assert.equal(paragraphText("First line<br>second line<br/>third"), "First line\nsecond line\nthird");
  assert.equal(paragraphText("Plain text.\r\n\r\nTyped in two paragraphs.\r\nAnd a line."), "Plain text.\n\nTyped in two paragraphs.\nAnd a line.");
  assert.equal(paragraphText("<ul><li>One</li><li>Two</li></ul><script>alert(1)</script>"), "One\n\nTwo");
  assert.equal(paragraphText("a\n\n\n\n\nb"), "a\n\nb");
  assert.equal(paragraphText(null), "");
  // A local number written the local way needs a country to become a link.
  assert.equal(whatsappDigits("0712 345 678", ""), "");
});
