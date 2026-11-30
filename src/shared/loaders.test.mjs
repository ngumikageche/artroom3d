import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage } from "./loaders.mjs";

const product = (id) => ({ id, name: `Product ${id}`, price: 100, slug: `product-${id}`, canonical_url: `/products/product-${id}` });

/** A `read` that answers every list with these products and this paging. */
const readWith = (extra) => async () => ({ products: [product(1), product(2)], ...extra });

test("RegEx counts the pages at the top of its list answer", async () => {
  // GET /public/products answers { products, page, pages, per_page, total }.
  const { page } = await loadPage({ route: "products", page: 1 }, readWith({ page: 1, pages: 4, per_page: 24, total: 90 }));
  assert.equal(page.pages, 4);
  assert.equal(page.products.length, 2);
});

test("a nested pagination (the preview stub's) counts the same way", async () => {
  const { page } = await loadPage({ route: "products", page: 1 }, readWith({ pagination: { page: 1, pages: 3, per_page: 24, total: 60 } }));
  assert.equal(page.pages, 3);
});

test("an answer that says nothing about pages is one page", async () => {
  const { page } = await loadPage({ route: "products", page: 1 }, readWith({}));
  assert.equal(page.pages, 1);
});

test("a search RegEx corrected carries the words it used", async () => {
  const answer = readWith({ search: { query: "vasline", corrected: "vaseline" } });
  const { page } = await loadPage({ route: "products", page: 1, query: "vasline" }, answer);
  assert.equal(page.query, "vasline");
  assert.equal(page.corrected, "vaseline");
});

test("a search found as typed, an older RegEx and no search have no correction", async () => {
  const asTyped = readWith({ search: { query: "vaseline", corrected: null } });
  assert.equal((await loadPage({ route: "products", page: 1, query: "vaseline" }, asTyped)).page.corrected, "");
  assert.equal((await loadPage({ route: "products", page: 1, query: "vaseline" }, readWith({}))).page.corrected, "");
  const stray = readWith({ search: { corrected: "vaseline" } });
  assert.equal((await loadPage({ route: "products", page: 1 }, stray)).page.corrected, "");
});

test("the home page's product total is read from the same place", async () => {
  const { page } = await loadPage({ route: "home" }, readWith({ page: 1, pages: 4, per_page: 24, total: 90 }));
  assert.equal(page.total, 90);
});

test("an article without a slug is found by its number, and carries its shelf's products", async () => {
  const asked = [];
  const read = async (path) => {
    asked.push(path);
    if (path.startsWith("/public/blogs/by-slug/")) return null;
    if (path === "/public/blogs/12") return { blog: { id: 12, title: "Colds", category_id: 17 } };
    if (path.startsWith("/public/products?")) return { products: [{ id: 5, name: "Strepsils", price: 300 }] };
    return null;
  };
  const { status, page } = await loadPage({ route: "article", slug: "12" }, read);
  assert.equal(status, 200);
  assert.equal(page.article.id, 12);
  assert.equal(page.products.length, 1);
  assert.ok(asked.some((path) => path.includes("category_id=17")));
  // A word that is not a number is not looked up by number.
  assert.equal((await loadPage({ route: "article", slug: "no-such-post" }, read)).status, 404);
});
