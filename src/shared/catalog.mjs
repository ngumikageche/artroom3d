/**
 * Reading the shop's catalogue out of RegEx's public payloads.
 *
 * Shared by the page (src/api/adapters.js) and the server that writes the first
 * HTML of every page, so the two cannot disagree about what a product's address
 * is, whether it has a price, or which categories a shopper can open.
 *
 * The rule throughout: a value the shop did not publish is absent, not guessed.
 */
import { normalizeSpace, paragraphText, safeHttpUrl, slugify, stripHtml } from "./text.mjs";

export function toNumber(value, fallback = null) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * `{ products: [...] }`, `{ data: [...] }` or a bare array — whichever arrived.
 *
 * Only the records in it: a `null` where a product should be is dropped here,
 * once, instead of being an error in whichever page reads the list first.
 */
export function listOf(payload, key) {
  const value = Array.isArray(payload) ? payload : payload?.[key] ?? payload?.data ?? payload?.items;
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];
}

/**
 * A product's slug as RegEx knows it.
 *
 * The list payload carries no `slug` field, only `canonical_url`, whose last
 * segment is the slug. Deriving it from the name instead — which is what this
 * storefront did — gives a different answer for every product that has been
 * renamed since it was created, and those are exactly the addresses the sitemap
 * publishes: the page opened from a search result said "Product not found".
 */
export function productSlug(product = {}) {
  const own = normalizeSpace(product.slug);
  if (own) return own;
  const canonical = normalizeSpace(product.canonical_url || product.canonicalUrl);
  if (canonical) {
    const path = canonical.replace(/^https?:\/\/[^/]+/i, "").split("?")[0].replace(/\/+$/, "");
    const last = path.split("/").filter(Boolean).pop();
    if (last) {
      try {
        return decodeURIComponent(last);
      } catch {
        return last;
      }
    }
  }
  return slugify(product.name);
}

/** Every picture the shop published for a product, primary first, no repeats. */
export function productImages(product = {}) {
  const fromList = Array.isArray(product.image_urls) && product.image_urls.length
    ? product.image_urls
    : Array.isArray(product.images)
      ? product.images.map((image) => (typeof image === "string" ? image : image?.url))
      : [];
  const all = [product.primary_image_url, ...fromList].map((url) => safeHttpUrl(url)).filter(Boolean);
  return [...new Set(all)];
}

/** The price list a row was served from: retail unless the account is on negotiated terms. */
export function priceTier(product = {}) {
  const tier = normalizeSpace(product.price_tier).toLowerCase();
  return ["trade", "wholesale", "special"].includes(tier) ? tier : "retail";
}

export const PRICE_TIER_LABELS = {
  trade: "Trade",
  wholesale: "Wholesale",
  special: "Special",
};

/**
 * What the shop disclosed about stock, or null when it disclosed nothing.
 *
 * With stock visibility set to "hidden" RegEx sends no stock keys at all. That
 * is the shop declining to say, and the page must then say nothing either —
 * not "In stock", not "Selling fast", not a unit count worked out from the
 * product's id.
 */
export function stockDisclosure(product = {}) {
  if (product.in_stock === undefined && product.stock_status === undefined) return null;
  const inStock = product.in_stock !== undefined
    ? Boolean(product.in_stock)
    : String(product.stock_status).toLowerCase() === "in_stock";
  const quantity = toNumber(product.stock_quantity);
  return { inStock, quantity };
}

/** A rating only where approved reviews stand behind it. */
export function productRating(product = {}) {
  const count = toNumber(product.review_count ?? product.reviews_count, 0) || 0;
  const rating = toNumber(product.rating, 0) || 0;
  return count > 0 && rating > 0 ? { rating, count } : null;
}

/** Plain text of whatever the shop typed as the description. */
export function productDescription(product = {}) {
  return paragraphText(product.description || "");
}

/**
 * Free-text product fields that may arrive as a string, a list or an object.
 * Returned as a list of short lines, or [] when there is nothing.
 */
export function textLines(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === "string" ? entry : entry?.label && entry?.value ? `${entry.label}: ${entry.value}` : entry?.name || entry?.value || ""))
      .map((line) => stripHtml(line))
      .filter(Boolean);
  }
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([key, entry]) => `${normalizeSpace(key)}: ${stripHtml(typeof entry === "string" || typeof entry === "number" ? String(entry) : "")}`)
      .filter((line) => !line.endsWith(": "));
  }
  return String(value)
    .split(/\r?\n|•|<br\s*\/?>|<\/li>/i)
    .map((line) => stripHtml(line).replace(/^[-*·]\s*/, ""))
    .filter(Boolean);
}

/** Specifications as label/value pairs, from an object, a list of pairs, or "Label: value" lines. */
export function specificationPairs(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (entry && typeof entry === "object") {
          const label = normalizeSpace(entry.label || entry.name || entry.key);
          const text = normalizeSpace(entry.value ?? entry.text);
          return label && text ? { label, value: text } : null;
        }
        return splitPair(entry);
      })
      .filter(Boolean);
  }
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([label, entry]) => ({ label: normalizeSpace(label), value: normalizeSpace(typeof entry === "object" ? "" : entry) }))
      .filter((pair) => pair.label && pair.value);
  }
  return textLines(value).map(splitPair).filter(Boolean);
}

function splitPair(line) {
  const text = normalizeSpace(line);
  const at = text.indexOf(":");
  if (at <= 0 || at === text.length - 1) return null;
  return { label: text.slice(0, at).trim(), value: text.slice(at + 1).trim() };
}

export function subcategoriesOf(category = {}) {
  const list = category.subcategories || category.sub_categories || [];
  return (Array.isArray(list) ? list : [])
    .map((sub) => (typeof sub === "string" ? { name: sub, slug: slugify(sub) } : { id: sub?.id, name: normalizeSpace(sub?.name), slug: sub?.slug || slugify(sub?.name) }))
    .filter((sub) => sub.name);
}

/**
 * The categories a shopper can open something in.
 *
 * RegEx lists every category the shop has created; a shop that imported a
 * department list and stocked a third of it would otherwise show a menu where
 * most links open an empty shelf. When the payload carries counts, the empty
 * ones are left out of navigation (their pages still answer, as `noindex`).
 * A payload without counts is trusted as it is.
 */
export function stockedCategories(categories = []) {
  const list = Array.isArray(categories) ? categories : [];
  const counted = list.some((category) => category?.product_count !== undefined && category?.product_count !== null);
  if (!counted) return list;
  return list.filter((category) => Number(category.product_count) > 0);
}

export function categoryProductCount(category = {}) {
  const count = toNumber(category.product_count);
  return count === null ? null : count;
}

/** Whether a product row is one the shop is discounting right now, by its own say-so. */
export function productDiscount(product = {}) {
  if (!product.has_discount) return 0;
  const percent = toNumber(product.discount_percent, 0) || 0;
  if (percent > 0) return percent;
  const price = toNumber(product.price, 0) || 0;
  const was = toNumber(product.old_price ?? product.original_price, 0) || 0;
  return was > price && price > 0 ? ((was - price) / was) * 100 : 0;
}

/** Newest first, the way the shop's own listing orders by default. */
export function byNewest(a, b) {
  return Number(b?.id || 0) - Number(a?.id || 0);
}

/* ------------------------------------------------------------------ */
/* The form a product comes in                                         */
/* ------------------------------------------------------------------ */

/**
 * The pictures this storefront can draw for a product that has no photograph
 * of its own: one per form a medicine comes in. Each is a file in
 * public/forms/, a pictogram and plainly not a photograph.
 */
export const PRODUCT_FORMS = {
  tablet: "Tablets",
  capsule: "Capsules",
  liquid: "Liquid",
  drops: "Drops",
  injection: "Injection",
  tube: "Cream, ointment or gel",
  sachet: "Sachets",
  pessary: "Pessary or suppository",
  spray: "Antiseptic",
  inhaler: "Inhaler",
  pack: "",
};

// The shop's own shelves, where a shelf is a form. Read before the product's
// name, because the shelf is the shop's deliberate filing: "ANTAGIT DS GEL
// 170ML" is filed under Syrups, and the word "gel" in it does not make it a tube.
const FORMS_BY_CATEGORY = [
  [/\bTAB(LET)?S?\b|\bCAPS?(ULES?)?\b/, "tablet"],
  [/\bSYRUPS?\b|\bSUSPENSIONS?\b|\bLIQUIDS?\b/, "liquid"],
  [/\bDROPS?\b/, "drops"],
  [/\bINJECTIONS?\b|\bINJECTABLES?\b/, "injection"],
  [/\bCREAMS?\b|\bOINTMENTS?\b|\bGELS?\b|\bTOPICALS?\b/, "tube"],
  [/\bSA(T)?CHETS?\b|\bPOWDERS?\b/, "sachet"],
  [/\bPESSAR(Y|IES)\b|\bSUPPOSITOR(Y|IES)\b/, "pessary"],
  [/\bANTISEPTICS?\b|\bSANITI[SZ]ERS?\b/, "spray"],
  [/\bINHALERS?\b/, "inhaler"],
];

// Otherwise, the words the shop itself put in the product's name.
const FORMS_BY_NAME = [
  [/\bINJ(ECTION)?\b|\bAMP(OULE)?S?\b|\bVIALS?\b/, "injection"],
  [/\bINH(ALER)?\b/, "inhaler"],
  [/\b(EYE|EAR|NASAL)?\s*DROPS?\b/, "drops"],
  [/\bSYR(UP)?\b|\bSUSP(ENSION)?\b|\bELIXIR\b|\bLINCTUS\b|\bLIQUID\b|\bMOUTH\s?WASH\b|\bSHAMPOO\b|\bLOTION\b/, "liquid"],
  [/\bCREAM\b|\bOINT(MENT)?\b|\bGEL\b/, "tube"],
  [/\bSA(T)?CHETS?\b|\bGRANULES\b|\bPOWDER\b/, "sachet"],
  [/\bPESS(ARY|ARIES)?\b|\bSUPP(OSITORY|OSITORIES)?\b/, "pessary"],
  [/\bSANITI[SZ]ER\b|\bSPRAY\b|\bANTISEPTIC\b/, "spray"],
  [/\bCAPS?(ULES?)?\b/, "capsule"],
  [/\bTAB(LET)?S?\b|\bCAPLETS?\b/, "tablet"],
  // A volume with no other word for it: something in a bottle.
  [/\b\d+(\.\d+)?\s?ML\b/, "liquid"],
];

/**
 * Which pictogram stands in for a product with no photograph.
 *
 * Worked out from two things the shop wrote — the category it filed the
 * product under, and the product's own name — and from nothing else: where
 * neither says what form the product comes in, the answer is "pack", a plain
 * medicine box. A pictogram is never a claim about what the product looks
 * like, and a wrong one (a tablet drawn for an injection) would still mislead,
 * so this prefers saying nothing to guessing.
 *
 * @returns {keyof PRODUCT_FORMS}
 */
export function productForm(product = {}) {
  const name = normalizeSpace(product?.name).toUpperCase();
  const category = normalizeSpace(product?.categoryName ?? product?.category_name ?? product?.apiCategoryName).toUpperCase();

  for (const [pattern, form] of FORMS_BY_CATEGORY) {
    if (!pattern.test(category)) continue;
    // "Tabs & Caps" is one shelf for two forms; the name says which.
    if (form === "tablet" && /\bCAPS?(ULES?)?\b/.test(name) && !/\bTAB(LET)?S?\b/.test(name)) return "capsule";
    return form;
  }
  for (const [pattern, form] of FORMS_BY_NAME) {
    if (pattern.test(name)) return form;
  }
  return "pack";
}

// What a product's own name says about it, for the card of a product with no
// photograph: the strength or the volume ("500 mg", "100 ml", "0.1%"), the
// doses of an inhaler, and how many come in the pack. ERP names carry these in
// a few fixed spellings ("ZINNAT TABLETS 500MG 10S", "FLUCLOXACILLIN 250MG
// CAPS 100*S", "VENTOLIN EVOHALER 200D"); a name that spells none of them gives
// nothing, rather than a guess.
const STRENGTH_UNITS = { MCG: "mcg", UG: "mcg", MG: "mg", G: "g", GM: "g", GMS: "g", KG: "kg", ML: "ml", L: "L", LTR: "L", IU: "IU", "%": "%" };
const STRENGTH_IN_NAME = /(?<![\w.])(\d+(?:\.\d+)?(?:\s?\/\s?\d+(?:\.\d+)?)*)\s?(MCG|UG|MG|GMS|GM|G|KG|ML|LTR|L|IU|%)(?![A-Z0-9])/i;
const DOSES_IN_NAME = /(?<![\w.])(\d{2,4})\s?D(?:OSES?)?(?![A-Z0-9])/i;
const PACK_WORD_IN_NAME = /(?<![\w.])(\d{1,4})\s?(TABLETS|TABS?|CAPSULES|CAPS?|SACHETS?|AMPOULES|AMPS?|VIALS?|PIECES|PCS|PAIRS?|STRIPS?)(?![A-Z])/i;
const PACK_COUNT_IN_NAME = /(?<![\w.])(\d{1,4})\s?(?:\*\s?)?['`’]?S(?![A-Z])/i;
const PACK_UNITS = {
  TAB: "TAB", TABS: "TAB", TABLETS: "TAB",
  CAP: "CAP", CAPS: "CAP", CAPSULES: "CAP",
  SACHET: "SACHET", SACHETS: "SACHET",
  AMP: "AMP", AMPS: "AMP", AMPOULES: "AMP",
  VIAL: "VIAL", VIALS: "VIAL",
  PCS: "PC", PIECES: "PC",
  PAIR: "PAIR", PAIRS: "PAIR",
  STRIP: "STRIP", STRIPS: "STRIP",
};
const PACK_UNIT_OF_FORM = { tablet: "TAB", capsule: "CAP", sachet: "SACHET", injection: "AMP", pessary: "PC" };

function packLabel(count, unit) {
  return `${count} ${unit}${count === 1 ? "" : "S"}`;
}

/**
 * The strength (or volume, or doses) and the pack size a product's name
 * states, as a card prints them: `{ strength: "500 mg", pack: "10 TABS" }`,
 * either "" when the name does not say.
 */
export function productLabels(product = {}) {
  const name = normalizeSpace(product?.name).toUpperCase();
  if (!name) return { strength: "", pack: "" };
  const form = product?.form || productForm(product);

  let strength = "";
  let rest = name;
  const measured = STRENGTH_IN_NAME.exec(name);
  if (measured) {
    const unit = STRENGTH_UNITS[measured[2].toUpperCase()];
    const amount = measured[1].replace(/\s+/g, "");
    strength = unit === "%" ? `${amount}%` : `${amount} ${unit}`;
    rest = name.slice(0, measured.index) + " " + name.slice(measured.index + measured[0].length);
  }

  let pack = "";
  // A percentage is a strength; the tube or bottle it comes in is the size.
  if (strength.endsWith("%")) {
    const size = STRENGTH_IN_NAME.exec(rest);
    const unit = size && STRENGTH_UNITS[size[2].toUpperCase()];
    if (unit && unit !== "%" && unit !== "mg" && unit !== "mcg" && unit !== "IU") pack = `${size[1]} ${unit.toUpperCase()}`;
  }
  const doses = pack ? null : DOSES_IN_NAME.exec(rest);
  if (doses) {
    const label = `${Number(doses[1])} doses`;
    if (strength) pack = `${Number(doses[1])} DOSES`;
    else strength = label;
    rest = rest.slice(0, doses.index) + " " + rest.slice(doses.index + doses[0].length);
  }
  if (!pack) {
    const worded = PACK_WORD_IN_NAME.exec(rest);
    const counted = worded ? null : PACK_COUNT_IN_NAME.exec(rest);
    const count = Number((worded || counted)?.[1]);
    if (count > 0) {
      const unit = worded ? PACK_UNITS[worded[2].toUpperCase()] : PACK_UNIT_OF_FORM[form] || "PC";
      pack = packLabel(count, unit);
    }
  }
  return { strength, pack };
}

/** The address of the pictogram for a form. */
export function formImage(form = "pack") {
  return `/forms/${Object.hasOwn(PRODUCT_FORMS, form) ? form : "pack"}.svg`;
}

/** What to show where a product's picture goes: its photograph, or its form's pictogram. */
export function productPicture(product = {}) {
  const photo = product?.image || product?.img || (Array.isArray(product?.images) ? product.images[0] : "") || "";
  if (photo) return { src: photo, photo: true, form: "" };
  const form = product?.form || productForm(product);
  return { src: formImage(form), photo: false, form };
}

/* ------------------------------------------------------------------ */
/* View models                                                         */
/* ------------------------------------------------------------------ */

function endsAt(value) {
  if (typeof value !== "string" || !value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/**
 * One product, as every surface of the storefront reads it.
 *
 * Built from the public payload and nothing else. Fields the shop left empty
 * come out empty ("" / [] / null) so a template can test for them and leave the
 * section out.
 */
function firstSize(sizes) {
  const first = Array.isArray(sizes) ? sizes[0] : "";
  return normalizeSpace(typeof first === "string" ? first : first?.name || first?.label || "");
}

export function productView(product = {}) {
  const images = productImages(product);
  const price = toNumber(product.price, 0) || 0;
  const was = toNumber(product.old_price ?? product.original_price);
  const tier = priceTier(product);
  const retail = toNumber(product.retail_price);
  const rating = productRating(product);
  const stock = stockDisclosure(product);
  const packSize = Math.floor(toNumber(product.pack_size, 0) || 0);
  const piecePrice = toNumber(product.piece_price, 0) || 0;
  const prescription = Boolean(product.requires_prescription);

  return {
    id: product.id,
    name: normalizeSpace(product.name),
    slug: productSlug(product),
    sku: normalizeSpace(product.sku),
    brand: normalizeSpace(product.brand),
    description: productDescription(product),
    price,
    oldPrice: was && was > price ? was : null,
    currency: normalizeSpace(product.currency) || "KES",
    discount: productDiscount(product),
    // When the running discount ends, for a countdown; null when it has no end.
    discountEndsAt: endsAt(product.discount_ends_at),
    tier,
    retailPrice: retail && retail > price ? retail : null,
    image: images[0] || "",
    images,
    // Which pictogram to draw while there is no photograph, and what the
    // name says about strength and pack size, printed on it.
    form: productForm(product),
    ...productLabels(product),
    categoryId: product.category_id ?? null,
    categoryName: normalizeSpace(product.category_name),
    subcategoryId: product.subcategory_id ?? null,
    subcategoryName: normalizeSpace(product.subcategory_name),
    // A work's size is its first size option ("60 x 50 cm"), where Kizazi's first site kept it.
    dimensions: firstSize(product.sizes),
    requiresPrescription: Boolean(product.requires_prescription),
    isBestSeller: Boolean(product.is_best_seller),
    rating: rating?.rating ?? null,
    reviewCount: rating?.count ?? 0,
    inStock: stock ? stock.inStock : null,
    stockQuantity: stock?.quantity ?? null,
    // Selling single pieces: only when the shop says so, the pack has more than one piece and a piece has a price.
    packSize: packSize > 1 ? packSize : null,
    packWord: normalizeSpace(product.pack_label).toLowerCase() || "pack",
    sellsPieces: Boolean(product.sells_pieces) && packSize > 1 && piecePrice > 0 && !prescription,
    pieceLabel: normalizeSpace(product.piece_label).toLowerCase() || "piece",
    piecePrice: piecePrice > 0 ? piecePrice : null,
    piecesAvailable: toNumber(product.pieces_available),
    // Whether single pieces are in stock, from a shop that shows availability without counts.
    piecesInStock: typeof product.pieces_in_stock === "boolean" ? product.pieces_in_stock : null,
    openPieces: toNumber(product.open_pieces),
    keyFeatures: textLines(product.key_features),
    specifications: specificationPairs(product.specifications),
    ingredients: textLines(product.ingredients_or_contents),
    additionalInformation: textLines(product.additional_information),
    deliveryTerms: paragraphText(product.delivery_terms || ""),
    returnsTerms: paragraphText(product.returns_terms || ""),
    medicalConditions: (Array.isArray(product.medical_conditions) ? product.medical_conditions : []).map(normalizeSpace).filter(Boolean),
    tags: (Array.isArray(product.tags) ? product.tags : []).map(normalizeSpace).filter(Boolean),
    seo: product.seo && typeof product.seo === "object" ? product.seo : null,
  };
}

export function categoryView(category = {}) {
  return {
    id: category.id ?? null,
    name: normalizeSpace(category.name),
    slug: normalizeSpace(category.slug) || slugify(category.name),
    description: stripHtml(category.description || ""),
    image: safeHttpUrl(category.image_url || ""),
    productCount: categoryProductCount(category),
    subcategories: subcategoriesOf(category),
    brands: (Array.isArray(category.brands) ? category.brands : []).map(normalizeSpace).filter(Boolean),
    medicalConditions: (Array.isArray(category.medical_conditions) ? category.medical_conditions : []).map(normalizeSpace).filter(Boolean),
  };
}

const BLOCK_TYPES = new Set(["heading", "paragraph", "list", "quote", "image", "divider"]);

/**
 * A post's sections as RegEx sends them (content_blocks: heading, paragraph, list, quote, image, divider; plain
 * text only), kept only where they are of a known type and say something. Empty for a post written as one text.
 */
export function blogBlocks(blocks) {
  return (Array.isArray(blocks) ? blocks : [])
    .filter((block) => block && BLOCK_TYPES.has(block.type))
    .map((block) => ({
      type: block.type,
      text: normalizeSpace(block.text),
      level: block.level === 3 ? 3 : 2,
      style: block.style === "numbered" ? "numbered" : "bulleted",
      items: (Array.isArray(block.items) ? block.items : []).map(normalizeSpace).filter(Boolean),
      cite: normalizeSpace(block.cite),
      url: safeHttpUrl(block.url || ""),
      caption: normalizeSpace(block.caption),
    }))
    .filter((block) => block.type === "divider" || block.text || block.items.length || block.url);
}

const SWATCH = /^#([0-9a-f]{6})\b\s*(.*)$/i;

/**
 * A list whose every item starts with a colour code ("#d7263d Red") is a row of swatches: the Colour
 * Journal writes them in RegEx's own editor as a bulleted list. `[{ hex, label }]`, or null for any
 * other list.
 */
export function swatchesOf(items = []) {
  const matches = items.map((item) => SWATCH.exec(String(item || "").trim()));
  if (!matches.length || matches.some((match) => !match)) return null;
  return matches.map((match) => ({ hex: `#${match[1].toLowerCase()}`, label: match[2] }));
}

export function blogView(blog = {}) {
  return {
    id: blog.id ?? null,
    // RegEx answers a post asked for by its slug with no `slug` field but a canonical_url that ends in it;
    // without this its canonical became /blog/<number>, a different address from the one in the sitemap.
    slug: normalizeSpace(blog.slug) || (/^\/blog\/([^/?#]+)$/.exec(String(blog.canonical_url || "").replace(/^https?:\/\/[^/]+/, "")) || [])[1] || "",
    title: normalizeSpace(blog.title),
    excerpt: stripHtml(blog.excerpt || ""),
    body: String(blog.description || blog.content || ""),
    // Its paragraphs kept: this is what the article page prints.
    text: paragraphText(blog.description || blog.content || ""),
    blocks: blogBlocks(blog.content_blocks),
    image: safeHttpUrl(blog.cover_image_url || blog.image_url || ""),
    author: normalizeSpace(blog.username || blog.author_name),
    category: normalizeSpace(blog.category_name),
    categoryId: blog.category_id ?? null,
    postedAt: blog.posted_at || blog.created_at || null,
    seo: blog.seo && typeof blog.seo === "object" ? blog.seo : null,
  };
}
