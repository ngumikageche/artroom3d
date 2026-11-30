import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryView, productView } from "./catalog.mjs";
import { aliasFor, parseLocation } from "./routes.mjs";
import { absoluteUrl, canonicalFor, categoryDescriptionMeta, describedShelves, fitTitle, headTags, homeDescription, homeTitle, overrideFor, productDescriptionMeta, productTitle, resolveSeo, withArticle } from "./seo.mjs";

const siteUrl = "https://shop.example";
const shop = { name: "Pharma and Allied", market: "Kenya", email: "info@shop.example", branches: [{ name: "Kikuyu branch", address: "Moi ave" }], policies: {}, socials: {} };
const product = productView({ id: 1, name: "IVERMECTIN 6MG 10`S(IVERKOT)", canonical_url: "/products/ivermectin-6mg-10-s-iverkot", price: 2500, currency: "KES", sku: "I0707", category_name: "PHARMACEUTICAL" });
const seoFor = (path, extra = {}, search = "") => resolveSeo({ route: parseLocation(path, search), siteUrl, shop, ...extra });

test("titles fit a search result and put what is sold before the shop's name", () => {
  // The fullest form that fits in sixty characters.
  assert.equal(homeTitle(shop), "Art Studio in Kenya – Original Art | Pharma and Allied");
  assert.equal(homeTitle({ name: "Abc", market: "Kenya" }), "Art Studio in Kenya – Original Art | Abc");
  assert.equal(homeTitle({ name: "Abc" }), "Art Studio – Original Art | Abc");
  assert.equal(productTitle(product, shop), "IVERMECTIN 6MG 10`S(IVERKOT) in Kenya | Pharma and Allied");
  assert.equal(productTitle({ name: "Panadol", price: 50 }, shop), "Panadol Price in Kenya | Pharma and Allied");
  // No price, no "Price".
  assert.equal(productTitle({ name: "Panadol", price: 0 }, shop), "Panadol in Kenya | Pharma and Allied");
  // A name that already says where is not told twice.
  assert.equal(productTitle({ name: "Panadol Kenya pack", price: 5 }, shop), "Panadol Kenya pack | Pharma and Allied");
  // No market known: no country is claimed.
  assert.equal(productTitle({ name: "Panadol", price: 5 }, { name: "Shop" }), "Panadol | Shop");
  for (const name of ["A", "A very long product name that goes on and on and on past any sensible limit for a title", "Mid length product name 500mg tablets"]) {
    assert.ok(productTitle({ name, price: 10 }, shop).length <= 60, name);
  }
  assert.equal(fitTitle(["x".repeat(70), "short"]), "short");
});

test("no two products share a description, and none promises what the record does not say", () => {
  const a = productDescriptionMeta(product, shop);
  const b = productDescriptionMeta(productView({ id: 2, name: "PARACETAMOL 60ML", price: 50, sku: "P0465", category_name: "SYRUPS" }), shop);
  assert.notEqual(a, b);
  assert.ok(a.includes("KSh 2,500"));
  assert.ok(a.length >= 50 && a.length <= 160, String(a.length));
  assert.ok(!/prescription/i.test(a));
  // What cannot be put in a basket here is not described as something to buy here.
  const restricted = productDescriptionMeta({ ...product, requiresPrescription: true }, shop);
  assert.ok(/prescription-only/i.test(restricted));
  assert.ok(!/^Buy /.test(restricted));
  assert.ok(a.startsWith("Buy "));
  assert.ok(!/^Buy /.test(productDescriptionMeta({ ...product, price: 0 }, shop)));
  // The shop's own description wins, cut cleanly.
  const own = productDescriptionMeta({ ...product, description: "A broad-spectrum antiparasitic tablet supplied in a pack of ten, for use as your doctor directs." }, shop);
  assert.ok(own.startsWith("A broad-spectrum"));
});

test("a category description says what the category holds", () => {
  const text = categoryDescriptionMeta(categoryView({ name: "TABS & CAPS", product_count: 39 }), shop, [{ name: "Panadol" }, { name: "Brufen" }]);
  assert.ok(text.includes("39 products"));
  assert.ok(text.includes("Panadol and Brufen"));
  const ranged = categoryDescriptionMeta({ name: "Boots", productCount: 4, subcategories: [{ name: "HIGH CUT" }, { name: "Low cut" }] }, shop, []);
  assert.ok(ranged.includes("high cut and low cut"));
});

test("every page gets one canonical address, with no query and no trailing slash", () => {
  assert.equal(canonicalFor("/", siteUrl), "https://shop.example/");
  assert.equal(canonicalFor("/about/", siteUrl), "https://shop.example/about");
  assert.equal(canonicalFor("/products?q=x", siteUrl), "https://shop.example/products");
  assert.equal(absoluteUrl("/a", ""), "/a");
  assert.equal(seoFor("/category/tabs-caps", { category: categoryView({ name: "TABS & CAPS", slug: "tabs-caps", product_count: 2 }), products: [product] }, "?filter=brand&value=X").canonical, "https://shop.example/category/tabs-caps");
});

test("what may and may not be indexed", () => {
  assert.ok(seoFor("/").robots.startsWith("index"));
  assert.ok(seoFor("/about").robots.startsWith("index"));
  assert.ok(seoFor("/product/x", { product }).robots.startsWith("index"));
  assert.ok(seoFor("/cart").robots.startsWith("noindex"));
  assert.ok(seoFor("/account").robots.startsWith("noindex"));
  assert.ok(seoFor("/products", {}, "?q=x").robots.startsWith("noindex"));
  // A page with nothing on it.
  assert.ok(seoFor("/category/empty", { category: categoryView({ name: "Empty", product_count: 0 }), empty: true }).robots.startsWith("noindex"));
  assert.ok(seoFor("/offers", { empty: true }).robots.startsWith("noindex"));
});

test("a page that does not exist says so and names no canonical", () => {
  for (const seo of [seoFor("/faq"), seoFor("/product/gone", { missing: true }), seoFor("/privacy")]) {
    assert.equal(seo.kind, "not-found");
    assert.equal(seo.canonical, "");
    assert.ok(seo.robots.startsWith("noindex"));
    assert.deepEqual(seo.jsonld, []);
  }
});

test("a policy page exists once the shop has written the policy", () => {
  const seo = seoFor("/privacy", { shop: { ...shop, policies: { privacy: "We keep your order details for as long as the law requires." } } });
  assert.equal(seo.kind, "policy");
  assert.equal(seo.heading, "Privacy policy");
  assert.ok(seo.description.startsWith("We keep"));
});

test("a policy is described by its opening words, not its date line or headings", () => {
  const privacy = "Effective date: 14 November 2026\n\n1. Introduction\n\nWe protect your information.\n\nThis policy explains how.";
  const seo = seoFor("/privacy", { shop: { ...shop, policies: { privacy } } });
  assert.equal(seo.description, "We protect your information. This policy explains how.");
});

// Kizazi has no terms until the owner writes them, so no other address leads to /terms yet.
test("the terms and conditions have their own address once written", () => {
  const seo = seoFor("/terms", { shop: { ...shop, policies: { terms: "Introduction\n\nWelcome to our websites." } } });
  assert.equal(seo.kind, "policy");
  assert.equal(seo.heading, "Terms and conditions");
  assert.equal(aliasFor("/terms-and-conditions"), "");
});

test("the owner's saved title is used whole, with nothing appended", () => {
  const overrides = { overrides: { "/about/": { title: "About us, by the owner" }, "/product/ivermectin-6mg-10-s-iverkot": { description: "Owner's own description of ivermectin tablets for this shop." } }, updated_at: "2026-10-05T08:00:00Z" };
  assert.equal(seoFor("/about", { overrides }).title, "About us, by the owner");
  assert.equal(seoFor("/about", { overrides }).ownerTitle, true);
  const withDescription = seoFor("/product/ivermectin-6mg-10-s-iverkot", { product, overrides });
  assert.equal(withDescription.description, "Owner's own description of ivermectin tablets for this shop.");
  // The title was not overridden, so it is still the computed one.
  assert.ok(withDescription.title.startsWith("IVERMECTIN"));
  // From the API's own seo block.
  assert.equal(seoFor("/", { apiSeo: { title: "Owner Home Title", jsonld: [] } }).title, "Owner Home Title");
  assert.equal(overrideFor(overrides, "/about").title, "About us, by the owner");
  assert.equal(overrideFor(overrides, "/contact"), null);
  // Never applied to a page that does not exist.
  assert.equal(seoFor("/about-x", { overrides: { overrides: { "/about-x": { title: "Ghost" } } } }).title, "Page Not Found | Pharma and Allied");
});

test("structured data: a product at zero is not on offer, and no rating without reviews", () => {
  const priced = seoFor("/product/ivermectin-6mg-10-s-iverkot", { product }).jsonld;
  assert.equal(priced[0]["@type"], "Product");
  assert.equal(priced[0].offers.price, "2500.00");
  assert.equal(priced[0].aggregateRating, undefined);
  // Stock not published: availability is not claimed.
  assert.equal(priced[0].offers.availability, undefined);
  assert.equal(priced[1]["@type"], "BreadcrumbList");

  const free = productView({ id: 3, name: "NEW ITEM", price: 0, canonical_url: "/products/new-item" });
  assert.equal(seoFor("/product/new-item", { product: free }).jsonld[0].offers, undefined);

  // RegEx's own node is preferred, and repaired the same way.
  const provided = { ...free, seo: { jsonld: [{ "@type": "Product", name: "NEW ITEM", gtin13: "616", offers: { "@type": "Offer", price: "0.00" } }] } };
  const node = seoFor("/product/new-item", { product: provided }).jsonld[0];
  assert.equal(node.gtin13, "616");
  assert.equal(node.offers, undefined);
});

test("the home page names the shop, the site and its search", () => {
  const seo = seoFor("/", { products: [product], apiSeo: { jsonld: [{ "@type": "Organization", name: "Pharma and Allied" }] } });
  const types = seo.jsonld.map((node) => node["@type"]);
  assert.deepEqual(types, ["Organization", "WebSite", "ItemList"]);
  assert.equal(seo.jsonld[1].potentialAction.target.urlTemplate, "https://shop.example/products?q={search_term_string}");
  assert.equal(seo.heading, "Pharma and Allied – Art Studio in Kenya");
});

test("head tags carry the description, the canonical and the social preview", () => {
  const tags = headTags(seoFor("/product/x", { product }));
  const find = (key) => tags.find((entry) => Object.values(entry.attrs).includes(key));
  assert.ok(find("description"));
  assert.equal(find("canonical").attrs.href, "https://shop.example/product/ivermectin-6mg-10-s-iverkot");
  assert.equal(find("og:type").attrs.content, "product");
  assert.ok(find("og:title"));
  assert.equal(find("twitter:card").attrs.content, "summary");
  // No canonical for a missing page.
  assert.equal(headTags(seoFor("/faq")).some((entry) => entry.attrs.rel === "canonical"), false);
});

test("a country typed with a bracket in it is text, not a pattern", () => {
  const odd = { ...shop, market: "Kenya (East" };
  assert.ok(productTitle(product, odd).includes("IVERMECTIN"));
  const nested = { ...shop, market: "(a+)+$" };
  assert.ok(productTitle({ ...product, name: `${"a".repeat(40)}!` }, nested).length > 0);
});

test("the home page reads as a sentence and names the shelves that hold something, fullest first", () => {
  assert.equal(withArticle("pharmacy"), "a pharmacy");
  assert.equal(withArticle("online pharmacy"), "an online pharmacy");
  const shelves = describedShelves([
    { name: "1", productCount: 0 },
    { name: "Allergy & Hay Fever", productCount: 102 },
    { name: "Antiseptic", productCount: 0 },
    { name: "Vitamins & Supplements", productCount: 224 },
    { name: "Stomach & Digestion", productCount: 207 },
    { name: "New shelf", productCount: null },
  ]);
  assert.deepEqual(shelves, ["Vitamins & Supplements", "Stomach & Digestion", "Allergy & Hay Fever", "New shelf"]);
  const description = homeDescription({ name: "Tenara Pharmacy", market: "Kenya" }, { categoryNames: shelves });
  assert.ok(description.startsWith("Tenara Pharmacy is an art studio in Kenya. Shop vitamins & supplements, stomach & digestion"), description);
  assert.ok(!/\ban pharmacy\b/.test(description));
});

test("the shop's own pages name its town, county and nearby areas; a product's title keeps the country", async () => {
  const { organisationNode, staticPageMeta } = await import("./seo.mjs");
  const local = { ...shop, name: "Tenara Pharmacy", city: "Ruiru", county: "Kiambu County", areas: ["Kamakis", "Membley", "Kimbo", "Gatongora"], branch: { town: "Ruiru", address: "Bushgate Towers", mapHref: "https://maps.example/x" } };
  assert.match(homeDescription(local, { categoryNames: ["Vitamins"] }), /^Tenara Pharmacy is an art studio in Ruiru, Kiambu County, serving Kamakis, Membley and Kimbo\./);
  assert.match(staticPageMeta("about", local).title, /Art Studio in Ruiru/);
  assert.match(staticPageMeta("blog", local).title, /^Colour Journal/); // a journal on colour is not local
  assert.match(productTitle(product, local), /in Kenya/);
  assert.match(productDescriptionMeta(product, local), /from Tenara Pharmacy in Ruiru/);
  const node = organisationNode(local, siteUrl);
  assert.equal(node.address.addressRegion, "Kiambu County");
  assert.equal(node.hasMap, "https://maps.example/x");
  assert.deepEqual(node.areaServed.map((place) => place.name), ["Ruiru", "Kamakis", "Membley", "Kimbo", "Gatongora"]);
  // A shop with no town claims no areas and keeps its country.
  assert.equal(organisationNode(shop, siteUrl).areaServed, undefined);
  assert.match(homeDescription(shop), /an art studio in Kenya\./);
});
