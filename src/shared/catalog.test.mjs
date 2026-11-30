import assert from "node:assert/strict";
import { test } from "node:test";
import { PRODUCT_FORMS, categoryView, formImage, listOf, priceTier, productDiscount, productForm, productImages, productPicture, productRating, productSlug, productView, specificationPairs, stockDisclosure, stockedCategories, textLines, productLabels } from "./catalog.mjs";

test("a product's slug is RegEx's, not one made from its name", () => {
  // Renamed after it was created: the slug kept the old spelling.
  assert.equal(productSlug({ name: "RIFAXIO 550MG 10S(RIFAXIMIN)", canonical_url: "/products/rifaxio-550mg-10-s-rifaximin" }), "rifaxio-550mg-10-s-rifaximin");
  assert.equal(productSlug({ canonical_url: "https://shop.example/product/5.11-boot/" }), "5.11-boot");
  assert.equal(productSlug({ slug: "own", canonical_url: "/products/other" }), "own");
  assert.equal(productSlug({ name: "Only A Name" }), "only-a-name");
});

test("stock is null when the shop does not publish it", () => {
  assert.equal(stockDisclosure({ name: "x", price: 5 }), null);
  assert.deepEqual(stockDisclosure({ in_stock: true, stock_quantity: "4" }), { inStock: true, quantity: 4 });
  assert.deepEqual(stockDisclosure({ stock_status: "out_of_stock" }), { inStock: false, quantity: null });
});

test("a rating needs reviews behind it", () => {
  assert.equal(productRating({ rating: 4.8, review_count: 0 }), null);
  assert.equal(productRating({ rating: null, reviews_count: 3 }), null);
  assert.deepEqual(productRating({ rating: 4.5, reviews_count: 3 }), { rating: 4.5, count: 3 });
});

test("a discount is only what RegEx says is running", () => {
  assert.equal(productDiscount({ price: 80, old_price: 100 }), 0);
  assert.equal(productDiscount({ has_discount: true, price: 80, old_price: 100 }), 20);
  assert.equal(productDiscount({ has_discount: true, discount_percent: 15 }), 15);
});

test("price tiers: trade, wholesale and special are three lists, not one", () => {
  assert.equal(priceTier({ price_tier: "trade" }), "trade");
  assert.equal(priceTier({ price_tier: "wholesale" }), "wholesale");
  assert.equal(priceTier({ price_tier: "special" }), "special");
  assert.equal(priceTier({ price_tier: "retail" }), "retail");
  assert.equal(priceTier({}), "retail");
});

test("only real pictures are pictures", () => {
  assert.deepEqual(productImages({ primary_image_url: "https://a/b.jpg", image_urls: ["https://a/b.jpg", "javascript:x", "https://a/c.jpg"] }), ["https://a/b.jpg", "https://a/c.jpg"]);
  assert.deepEqual(productImages({ images: [{ url: "https://a/d.jpg" }, "https://a/e.jpg"] }), ["https://a/d.jpg", "https://a/e.jpg"]);
  assert.deepEqual(productImages({}), []);
});

test("an unpublished field comes out empty, not invented", () => {
  const view = productView({ id: 1, name: "  IVERMECTIN 6MG  ", price: 2500, currency: "KES", sku: "I0707", category_name: "PHARMACEUTICAL", canonical_url: "/products/ivermectin-6mg" });
  assert.equal(view.name, "IVERMECTIN 6MG");
  assert.equal(view.description, "");
  assert.equal(view.brand, "");
  assert.equal(view.image, "");
  assert.equal(view.rating, null);
  assert.equal(view.reviewCount, 0);
  assert.equal(view.inStock, null);
  assert.equal(view.oldPrice, null);
  assert.deepEqual(view.keyFeatures, []);
  assert.deepEqual(view.specifications, []);
  assert.equal(view.slug, "ivermectin-6mg");
});

test("free-text fields are read however they were typed", () => {
  assert.deepEqual(textLines("Fast\n- Light\n• Strong"), ["Fast", "Light", "Strong"]);
  assert.deepEqual(textLines(["a", { label: "L", value: "V" }]), ["a", "L: V"]);
  assert.deepEqual(textLines(null), []);
  assert.deepEqual(specificationPairs("Strength: 500mg\nPack: 10s\nnot a pair"), [{ label: "Strength", value: "500mg" }, { label: "Pack", value: "10s" }]);
  assert.deepEqual(specificationPairs({ Pack: "10", Empty: "" }), [{ label: "Pack", value: "10" }]);
});

test("empty categories are left out of navigation when counts are known", () => {
  assert.equal(stockedCategories([{ name: "a", product_count: 0 }, { name: "b", product_count: 3 }]).length, 1);
  // No counts in the payload: trust the list as it is.
  assert.equal(stockedCategories([{ name: "a" }, { name: "b" }]).length, 2);
  assert.equal(categoryView({ name: "TABS & CAPS", product_count: 39 }).slug, "tabs-caps");
});

test("a list of records holds only records", () => {
  assert.deepEqual(listOf({ products: [null, { id: 1 }, "x", 0, { id: 2 }] }, "products"), [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(listOf([null, { id: 3 }], "products"), [{ id: 3 }]);
  assert.deepEqual(listOf({ products: "none" }, "products"), []);
  assert.deepEqual(listOf(null, "products"), []);
});

test("the pictogram for a product comes from the shop's own shelf, then the product's own name", () => {
  const form = (name, category = "") => productForm({ name, category_name: category });
  // A shelf that is a form decides it.
  assert.equal(form("GABAPENTIN 300MG 10`S(GABAZ)", "TABS & CAPS"), "tablet");
  assert.equal(form("NERVIJEN P CAPS 10`S", "TABS & CAPS"), "capsule");
  assert.equal(form("KLEAR INH. CAPS 10`S(KARVOL GEN)", "TABS & CAPS"), "capsule");
  assert.equal(form("PARACETAMOL 60ML(TAMEDOL)PCM", "SYRUPS"), "liquid");
  // …even against a word in the name: this is an oral gel, filed under syrups.
  assert.equal(form("ANTAGIT DS GEL 170ML(MINT)", "SYRUPS"), "liquid");
  assert.equal(form("HYPOMER  EYE GEL 10GM", "DROPS"), "drops");
  assert.equal(form("VITAPOS EYE OINT", "CREAM & OINTMENTS"), "tube");
  assert.equal(form("FLUPHENAZINE INJ 1`S(GENERIC)", "INJECTIONS"), "injection");
  assert.equal(form("COLLAJOINT SATCHETS 10`S", "SATCHETS"), "sachet");
  assert.equal(form("CLOTRINE V1 PESS(CLOTRIMAZOLE )", "PESSARIES & SUPPOSITORY"), "pessary");
  assert.equal(form("HAND SANITIZER 120ML(SPRAY)", "ANTISEPTICS"), "spray");
  // A shelf that says nothing about form: the name's own words.
  assert.equal(form("COFERB PLUS SYRUP 120ML", "PHARMACEUTICAL"), "liquid");
  assert.equal(form("NEOVITA CAPS 30`S", "PHARMACEUTICAL"), "capsule");
  assert.equal(form("CETLEVO 5MG TABS 10`S", "PHARMACEUTICAL"), "tablet");
  assert.equal(form("STAFEN EYE DROPS(KETOTIFEN)", "PHARMACEUTICAL"), "drops");
  assert.equal(form("OZEMPIC 0.5MG INJ", "PHARMACEUTICAL"), "injection");
  assert.equal(form("SALTROL 25/250 INH(SERETIDE GEN)", "PHARMACEUTICAL"), "inhaler");
  assert.equal(form("KETOCONAZOLE SHAMPOO(CLEARSUM)", "PHARMACEUTICAL"), "liquid");
  assert.equal(form("ORACOOL MOUTH WASH 200ML(ICE MINT)", "PHARMACEUTICAL"), "liquid");
  assert.equal(form("MULTIVITAMIN 200ML(ABIVIT)", "PHARMACEUTICAL"), "liquid");
  assert.equal(form("ACTILIFE DAILY FLORA SATCHETS 10`S", "PHARMACEUTICAL"), "sachet");
  // Neither says: a plain pack, not a guess.
  assert.equal(form("IVERMECTIN 6MG 10`S(IVERKOT)", "PHARMACEUTICAL"), "pack");
  assert.equal(form("OXYGEN NEBULIZER ADULT MASK", "PHARMACEUTICAL"), "pack");
  assert.equal(form("NEW ITEM 1'S"), "pack");
  assert.equal(form(""), "pack");
  // Every form has a picture, and an unknown one falls back to the pack.
  for (const key of Object.keys(PRODUCT_FORMS)) assert.equal(formImage(key), `/forms/${key}.svg`);
  assert.equal(formImage("constructor"), "/forms/pack.svg");
  assert.equal(productView({ id: 1, name: "BROXOL SYR 200ML", category_name: "SYRUPS" }).form, "liquid");
});

test("a photograph is shown as one, and a pictogram is never mistaken for one", () => {
  assert.deepEqual(productPicture({ name: "X TABS", image: "https://img.example/x.jpg" }), { src: "https://img.example/x.jpg", photo: true, form: "" });
  assert.deepEqual(productPicture({ name: "X TABS", img: "" }), { src: "/forms/tablet.svg", photo: false, form: "tablet" });
  assert.deepEqual(productPicture({ name: "X", form: "drops" }), { src: "/forms/drops.svg", photo: false, form: "drops" });
});

test("a card reads the strength and the pack size from the product's own name", () => {
  const cases = [
    ["ZINNAT TABLETS 500MG 10S", "500 mg", "10 TABS"],
    ["FLUCLOXACILLIN 250MG CAPS 100*S (KLOXY-F)", "250 mg", "100 CAPS"],
    ["PIRICLOR TABS 4MG(CHLORPHENIRAMINE)100S", "4 mg", "100 TABS"],
    ["GLENCEE DZ EFF TABS 1G 20S", "1 g", "20 TABS"],
    ["ALBENCEL 400MG TABS 1S", "400 mg", "1 TAB"],
    ["ZENTEL SUSPENSION 20ML", "20 ml", ""],
    ["TACROZ FORTE OINT 0.1% 10GM", "0.1%", "10 G"],
    ["VENTOLIN EVOHALER 200D", "200 doses", ""],
    ["SERETIDE 25/250MCG 120D", "25/250 mcg", "120 DOSES"],
    ["EMPAFLO M 12.5/1000MG(EMPAGLIFLOZIN+METFORMIN)30S", "12.5/1000 mg", "30 PCS"],
    ["ORS SACHETS LOW OSMOLARITY 20S", "", "20 SACHETS"],
    ["WOODEN TONGUE DEPRESSORS 100`S", "", "100 PCS"],
    ["DAPIGA-10 (DAPAGLIFLOZIN) 30*S", "", "30 PCS"],
  ];
  for (const [name, strength, pack] of cases) {
    assert.deepEqual(productLabels({ name }), { strength, pack }, name);
  }
  // A size, a model number or a vitamin is not a strength or a pack.
  assert.deepEqual(productLabels({ name: "SURGICAL GLOVES 7.5 PAIR" }), { strength: "", pack: "" });
  assert.deepEqual(productLabels({ name: "VITAMIN B12 INJ" }), { strength: "", pack: "" });
  assert.deepEqual(productLabels({ name: "SAFETELMI 40H" }), { strength: "", pack: "" });
  assert.deepEqual(productLabels({ name: "" }), { strength: "", pack: "" });
});

test("a post's sections are kept in order, known kinds only, plain text, and its cover and shelf read", async () => {
  const { blogView } = await import("./catalog.mjs");
  const view = blogView({
    title: "Colds", category_id: 21, cover_image_url: "https://img.example/c.jpg", image_url: "https://img.example/old.jpg",
    content_blocks: [
      { type: "heading", text: "What to keep", level: 3 },
      { type: "list", style: "numbered", items: ["ORS", " ", "Paracetamol"] },
      { type: "script", text: "nope" },
      { type: "paragraph", text: "  " },
      { type: "image", url: "javascript:alert(1)" },
      { type: "divider" },
      { type: "quote", text: "Ask us", cite: "Pharmacist" },
    ],
  });
  assert.deepEqual(view.blocks.map((block) => block.type), ["heading", "list", "divider", "quote"]);
  assert.equal(view.blocks[0].level, 3);
  assert.deepEqual(view.blocks[1].items, ["ORS", "Paracetamol"]);
  assert.equal(view.image, "https://img.example/c.jpg");
  assert.equal(view.categoryId, 21);
  assert.deepEqual(blogView({ description: "One text" }).blocks, []);
  // A post read by its slug names it only in canonical_url: that is its address, not /blog/<number>.
  assert.equal(blogView({ id: 1, canonical_url: "https://shop.example/blog/rainy-season" }).slug, "rainy-season");
  assert.equal(blogView({ id: 1, canonical_url: "/blog/rainy-season" }).slug, "rainy-season");
  assert.equal(blogView({ id: 1 }).slug, "");
});

test("a list of colour codes is a row of swatches; any other list is not", async () => {
  const { swatchesOf } = await import("./catalog.mjs");
  assert.deepEqual(swatchesOf(["#D7263D Red", "#3a9d4f  Green", "#1f4e9c"]), [
    { hex: "#d7263d", label: "Red" },
    { hex: "#3a9d4f", label: "Green" },
    { hex: "#1f4e9c", label: "" },
  ]);
  assert.equal(swatchesOf(["#d7263d Red", "Mix them evenly"]), null);
  assert.equal(swatchesOf(["#d7263dRed"]), null);
  assert.equal(swatchesOf(["#fff White"]), null);
  assert.equal(swatchesOf([]), null);
});
