import assert from "node:assert/strict";
import { test } from "node:test";
import { composeDocument, hasMarkers } from "./document.mjs";

const template = `<!doctype html><html lang="en"><head><!-- seo:start --><title>Placeholder</title><meta name="robots" content="noindex" /><!-- seo:end --></head><body><div id="root"><!-- app:html --></div><!-- app:config --><script type="module" src="/assets/index.js"></script></body></html>`;

test("the page's tags, body and settings are put where the markers are", () => {
  assert.equal(hasMarkers(template), true);
  const html = composeDocument(template, { head: "<title>Real</title>", body: "<h1>Hello</h1>", config: { siteUrl: "https://shop.example" }, tracking: '<script type="text/plain" id="rx-analytics">x</script>' });
  assert.ok(html.includes("<title>Real</title>"));
  assert.ok(!html.includes("Placeholder"));
  assert.ok(!html.includes('content="noindex"'));
  assert.ok(html.includes('<div id="root"><h1>Hello</h1></div>'));
  assert.ok(html.includes('window.__STOREFRONT__={"siteUrl":"https://shop.example"}'));
  assert.ok(html.indexOf("__STOREFRONT__") < html.indexOf("/assets/index.js"));
  assert.ok(html.includes('id="rx-analytics"'));
});

test("a dollar sign in a product's name is printed, not treated as a replacement pattern", () => {
  const html = composeDocument(template, { head: "<title>Save $& more $1</title>", body: "<p>$& $` $'</p>" });
  assert.ok(html.includes("<title>Save $& more $1</title>"));
  assert.ok(html.includes("<p>$& $` $'</p>"));
});

test("settings cannot close the script they are written into", () => {
  const html = composeDocument(template, { config: { shopName: "</script><script>alert(1)</script>" } });
  assert.equal((html.match(/<script>alert/g) || []).length, 0);
});

test("with nothing to put in, the template's own placeholders stand", () => {
  const html = composeDocument(template, {});
  assert.ok(html.includes("<title>Placeholder</title>"));
  assert.ok(html.includes('<div id="root"></div>'));
  assert.equal(hasMarkers("<html></html>"), false);
});
