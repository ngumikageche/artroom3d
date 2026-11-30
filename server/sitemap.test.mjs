import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeSitemap } from "./sitemap.mjs";

const xml = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://shop.example</loc><priority>1.0</priority></url><url><loc>https://shop.example/product/a</loc><lastmod>2026-10-01</lastmod></url><url><loc>https://shop.example/category/empty</loc></url></urlset>`;
const locs = (text) => [...text.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);

test("this storefront's own pages are added and its empty ones taken out", () => {
  const merged = mergeSitemap(xml, {
    add: ["https://shop.example/products", "https://shop.example/about", "https://shop.example/product/a"],
    drop: ["https://shop.example/category/empty"],
  });
  assert.deepEqual(locs(merged), ["https://shop.example", "https://shop.example/product/a", "https://shop.example/products", "https://shop.example/about"]);
  // What the API wrote about a page it already lists is left alone.
  assert.ok(merged.includes("<lastmod>2026-10-01</lastmod>"));
});

test("http and https spellings of one address are the same address", () => {
  const merged = mergeSitemap(xml, { add: ["http://shop.example/product/a", "http://shop.example/contact"], drop: ["http://shop.example/category/empty/"] });
  // Not listed twice, dropped despite the scheme, and added with the file's own origin.
  assert.deepEqual(locs(merged), ["https://shop.example", "https://shop.example/product/a", "https://shop.example/contact"]);
});

test("a page marked to drop is never added back", () => {
  const merged = mergeSitemap(xml, { add: ["https://shop.example/blog"], drop: ["https://shop.example/blog"] });
  assert.ok(!locs(merged).includes("https://shop.example/blog"));
});

test("an address needing escapes is written as valid XML", () => {
  const merged = mergeSitemap(xml, { add: ["https://shop.example/products?a=1&b=2"] });
  assert.ok(merged.includes("<loc>https://shop.example/products?a=1&amp;b=2</loc>"));
});

test("anything that is not a plain sitemap is passed through untouched", () => {
  const index = "<sitemapindex><sitemap><loc>https://shop.example/s1.xml</loc></sitemap></sitemapindex>";
  assert.equal(mergeSitemap(index, { add: ["https://shop.example/about"] }), index);
  assert.equal(mergeSitemap("<html>error</html>", { add: ["x"] }), "<html>error</html>");
  assert.equal(mergeSitemap("", {}), "");
  assert.equal(mergeSitemap(xml), xml);
});
