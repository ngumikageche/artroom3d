/**
 * What each page tells a search engine, a link preview and a screen reader.
 *
 * One function, resolveSeo, answers for every page. The server calls it to
 * write the <head> and the first HTML of a page before anything is sent; the
 * app calls it again on every navigation. They share it for the reason every
 * storefront that tried otherwise learned: two copies drift, and then the title
 * a crawler reads is not the one the page believes it has.
 *
 * Order of authority for a title or a description:
 *   1. What the owner wrote in RegEx (SEO > Pages). Used whole — nothing is
 *      appended to an owner's title, the shop name included.
 *   2. What the shop's own record says about the thing: a product's
 *      description, a category's.
 *   3. A sentence built from that record's facts — name, price, category.
 * Nothing here states a fact the record does not hold.
 */
import { readPolicy } from "./policyText.mjs";
import { POLICY_PAGES, buildArticleLink as buildBlogPostLink, buildCategoryLink, buildProductLink as buildItemLink } from "./routes.mjs";

/** Whether a parsed address is a page of the shop's (routes.mjs decides). */
const routeIsIndexable = (route) => Boolean(route?.index);
import { DESCRIPTION_LIMIT, SITE, TITLE_LIMIT } from "./site.mjs";
import { clipDescription, clipWords, escapeRegExp, formatList, formatPrice, normalizeSpace } from "./text.mjs";

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

export function shopName(shop = {}) {
  return normalizeSpace(shop?.name) || SITE.fallbackName;
}

/** The first candidate that fits a search result's title; otherwise the last one, cut at a word. */
export function fitTitle(candidates = [], limit = TITLE_LIMIT) {
  const list = candidates.map((candidate) => normalizeSpace(candidate)).filter(Boolean);
  return list.find((candidate) => candidate.length <= limit) || clipWords(list[list.length - 1] || "", limit);
}

export function titleWithBrand(text, shop) {
  const brand = shopName(shop);
  const label = normalizeSpace(text);
  if (!label) return brand;
  return fitTitle([`${label} | ${brand}`, label]);
}

/** Absolute when the site's origin is known; the path unchanged when it is not. */
export function absoluteUrl(value = "", siteUrl = "") {
  const raw = normalizeSpace(value);
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  const origin = String(siteUrl || "").replace(/\/+$/, "");
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  return origin ? `${origin}${path}` : path;
}

/** One address per page: no query, no trailing slash except on the home page. */
export function canonicalFor(path = "/", siteUrl = "") {
  const clean = String(path || "/").split("?")[0].split("#")[0];
  const trimmed = clean.length > 1 ? clean.replace(/\/+$/, "") : "/";
  return absoluteUrl(trimmed, siteUrl);
}

function comparablePath(path = "") {
  const value = String(path || "").split("?")[0].replace(/^https?:\/\/[^/]+/i, "");
  return (value.length > 1 ? value.replace(/\/+$/, "") : value) || "/";
}

/**
 * The owner's saved title and description for a path, from
 * GET /public/seo/overrides. Keys are paths as a site check stored them, so one
 * may carry a trailing slash this storefront's path does not.
 */
export function overrideFor(overrides, path) {
  const map = overrides?.overrides && typeof overrides.overrides === "object" ? overrides.overrides : overrides;
  if (!map || typeof map !== "object") return null;
  const wanted = comparablePath(path);
  for (const [key, value] of Object.entries(map)) {
    if (comparablePath(key) === wanted && value && typeof value === "object") {
      const title = normalizeSpace(value.title);
      const description = normalizeSpace(value.description);
      if (title || description) return { title, description };
    }
  }
  return null;
}

/** Owner text from an API `seo` block (product, category, article, home). */
function ownerText(apiSeo) {
  if (!apiSeo || typeof apiSeo !== "object") return null;
  const title = normalizeSpace(apiSeo.title);
  const description = normalizeSpace(apiSeo.description);
  return title || description ? { title, description } : null;
}

function inMarket(shop, prefix = " in ") {
  return shop?.market ? `${prefix}${shop.market}` : "";
}

/**
 * The shop's own town where it has one ("in Ruiru"), else its market: for the pages about the shop itself,
 * which are found by "pharmacy in Ruiru". Products and shelves keep the market ("… Price in Kenya"), the way
 * a medicine is looked up.
 */
function inPlace(shop, prefix = " in ") {
  const place = shop?.city || shop?.market;
  return place ? `${prefix}${place}` : "";
}

/** "Ruiru, Kiambu County, serving Kamakis, Membley and Kimbo" style words for a description, or "". */
function localWords(shop, areaCount = 3) {
  const town = normalizeSpace(shop?.city);
  if (!town) return "";
  const county = normalizeSpace(shop?.county);
  const areas = (Array.isArray(shop?.areas) ? shop.areas : []).map(normalizeSpace).filter(Boolean).slice(0, areaCount);
  return `${town}${county ? `, ${county}` : ""}${areas.length ? `, serving ${formatList(areas)}` : ""}`;
}

/* ------------------------------------------------------------------ */
/* Titles and descriptions                                             */
/* ------------------------------------------------------------------ */

export function homeTitle(shop = {}) {
  const brand = shopName(shop);
  const place = shop?.city || shop?.market || "";
  const where = place ? ` in ${place}` : "";
  return fitTitle([
    `${SITE.kind}${where} – ${SITE.offering} | ${brand}`,
    `${SITE.kind}${where} | ${brand}`,
    `${SITE.kind} | ${brand}`,
    brand,
  ]);
}

export function homeHeading(shop = {}) {
  const brand = shopName(shop);
  const place = shop?.city || shop?.market || "";
  return place ? `${brand} – ${SITE.kind} in ${place}` : `${brand} – ${SITE.kind}`;
}

/** "a" or "an" before a word, by its first letter: "a pharmacy", "an online shop". */
export function withArticle(word = "") {
  const text = normalizeSpace(word);
  return text ? `${/^[aeiou]/i.test(text) ? "an" : "a"} ${text}` : "";
}

/**
 * The shelves a description should name: those with something on them, the
 * fullest first. A shelf left empty after a reshuffle ("1", "Syrups") is not
 * what the shop sells; a shelf whose count is not known is kept, after them.
 */
export function describedShelves(categories = []) {
  return (Array.isArray(categories) ? categories : [])
    .filter((category) => category && category.name && category.productCount !== 0)
    .map((category, index) => ({ name: category.name, count: Number(category.productCount) || 0, index }))
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .map((category) => category.name);
}

export function homeDescription(shop = {}, { categoryNames = [], shippingLabels = [] } = {}) {
  const brand = shopName(shop);
  const ranges = categoryNames.map((name) => normalizeSpace(name).toLowerCase()).filter(Boolean).slice(0, 4);
  const ways = shippingLabels.map((label) => normalizeSpace(label).toLowerCase()).filter(Boolean).slice(0, 2);
  const local = localWords(shop);
  const parts = [`${brand} is ${withArticle(SITE.kindLower)}${local ? ` in ${local}` : inMarket(shop)}.`];
  parts.push(ranges.length ? `Shop ${formatList(ranges)} online.` : `Shop ${SITE.offeringLower} online.`);
  if (ways.length) parts.push(`${capitalise(formatList(ways))} available.`);
  return clipDescription(parts.join(" "), DESCRIPTION_LIMIT);
}

function capitalise(text = "") {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/**
 * A product's <title>, in the words it is searched by: the product, where, and
 * that there is a price — "… Price in Kenya" is how medicines are looked up.
 * The name is never shortened to make room for the rest, and "Price" is only
 * promised where there is one to show.
 */
export function productTitle(product = {}, shop = {}) {
  const brand = shopName(shop);
  const name = normalizeSpace(product?.name);
  if (!name) return brand;
  const market = shop?.market || "";
  const priced = Number(product?.price) > 0;
  // The country is the shop's own text and is matched as text. Written into
  // a pattern as it stood, a bracket in it was an error on every product page.
  const suffixes = market && !new RegExp(`\\b${escapeRegExp(market)}\\b`, "i").test(name)
    ? (priced ? [`Price in ${market}`, `in ${market}`] : [`in ${market}`])
    : [];
  return fitTitle([
    ...suffixes.map((suffix) => `${name} ${suffix} | ${brand}`),
    ...suffixes.map((suffix) => `${name} ${suffix}`),
    `${name} | ${brand}`,
    name,
  ]);
}

/**
 * The description a product page shows a search engine: the shop's own, cut
 * where a sentence ends; or, where the shop wrote nothing, a sentence built
 * from that product's own record so that no two products share one.
 */
export function productDescriptionMeta(product = {}, shop = {}) {
  const own = normalizeSpace(product?.description);
  if (own.length >= 50) return clipDescription(own, DESCRIPTION_LIMIT);

  const brand = shopName(shop);
  const name = normalizeSpace(product?.name);
  const price = Number(product?.price) > 0 ? formatPrice(product.price, product.currency) : "";
  const category = normalizeSpace(product?.categoryName);
  const maker = normalizeSpace(product?.brand);

  const parts = [];
  // "Buy … online" is said of what this website will actually sell: something
  // with a price that goes in a basket. A prescription-only product and one
  // with no price are listed here, not sold here.
  const sold = Boolean(price) && !product?.requiresPrescription;
  parts.push(sold
    ? `Buy ${name}${maker ? ` by ${maker}` : ""} online from ${brand}${inPlace(shop)} at ${price}.`
    : `${name}${maker ? ` by ${maker}` : ""} at ${brand}${inPlace(shop)}${price ? `, ${price}` : ""}.`);
  if (own) parts.push(own.endsWith(".") ? own : `${own}.`);
  if (product?.requiresPrescription) parts.push("Marked prescription-only by the shop.");
  if (category) parts.push(`See more in ${category}.`);
  if (product?.sku) parts.push(`Item code ${product.sku}.`);
  return clipDescription(parts.join(" "), DESCRIPTION_LIMIT);
}

export function categoryTitle(category = {}, shop = {}) {
  const brand = shopName(shop);
  const name = normalizeSpace(category?.name);
  if (!name) return brand;
  const market = shop?.market || "";
  return fitTitle([
    market ? `${name} – Buy Online in ${market} | ${brand}` : `${name} – Buy Online | ${brand}`,
    market ? `${name} in ${market} | ${brand}` : "",
    `${name} | ${brand}`,
    name,
  ]);
}

/**
 * A category's description: the shop's own where it wrote one, otherwise a
 * sentence from what the category actually holds — its ranges, or the first of
 * its products — so each category page says something of its own.
 */
export function categoryDescriptionMeta(category = {}, shop = {}, products = []) {
  const own = normalizeSpace(category?.description);
  if (own.length >= 50) return clipDescription(own, DESCRIPTION_LIMIT);

  const brand = shopName(shop);
  const name = normalizeSpace(category?.name);
  const count = Number(category?.productCount ?? products.length) || 0;
  const ranges = (category?.subcategories || []).map((sub) => normalizeSpace(sub?.name ?? sub).toLowerCase()).filter(Boolean).slice(0, 4);
  const examples = products.map((product) => normalizeSpace(product?.name)).filter(Boolean).slice(0, 3);

  const parts = [`Shop ${name} at ${brand}${inPlace(shop)}${count > 0 ? `: ${count} product${count === 1 ? "" : "s"}` : ""}.`];
  if (own) parts.push(own.endsWith(".") ? own : `${own}.`);
  if (ranges.length) parts.push(`Includes ${formatList(ranges)}.`);
  else if (examples.length) parts.push(`Includes ${formatList(examples)}.`);
  parts.push("Order online.");
  return clipDescription(parts.join(" "), DESCRIPTION_LIMIT);
}

/** What the About page holds, said from what there is to show on it. */
function aboutDescription(shop = {}) {
  const brand = shopName(shop);
  const count = (shop?.branches || []).length;
  const holds = [];
  if (count) holds.push(count === 1 ? "its branch" : `its ${count} branches`);
  if (shop?.email || shop?.phone) holds.push("how to reach it");
  const local = localWords(shop);
  return `${brand} is ${withArticle(SITE.kindLower)}${local ? ` in ${local}` : inMarket(shop)}.${holds.length ? ` About the shop, ${formatList(holds)}.` : " About the shop."}`;
}

/** How to reach the shop: the details it has published, and nothing it has not. */
function contactDescription(shop = {}) {
  const brand = shopName(shop);
  const ways = [];
  if (shop?.email) ways.push(`by email at ${shop.email}`);
  if (shop?.phone) ways.push(`by phone on ${shop.phone}`);
  const where = [shop?.address, shop?.city].map((part) => normalizeSpace(part)).filter(Boolean).join(", ");
  const count = (shop?.branches || []).length;
  const parts = [`Contact ${brand}${inPlace(shop)}${ways.length ? ` ${ways.join(" or ")}` : ""}.`];
  if (where) parts.push(`Address: ${where}.`);
  if (count) parts.push(count === 1 ? "One branch is listed." : `${count} branches are listed.`);
  return parts.join(" ");
}

/** Pages with one fixed address: heading, title and description from the shop's facts. */
export function staticPageMeta(route, shop = {}, extra = {}) {
  const brand = shopName(shop);
  const market = shop?.market || "";
  const table = {
    products: () => ({
      heading: extra.query ? `Search results for “${extra.query}”` : "All Products",
      title: extra.query
        ? titleWithBrand(`Search: ${extra.query}`, shop)
        : fitTitle([
          inPlace(shop) ? `All ${SITE.offering}${inPlace(shop)} | ${brand}` : `All ${SITE.offering} | ${brand}`,
          `All Products | ${brand}`,
        ]),
      description: `Browse every product at ${brand}${inPlace(shop)}: ${SITE.offeringLower}. Search by name or item code and order online.`,
    }),
    offers: () => ({
      heading: "Offers",
      title: fitTitle([
        inPlace(shop) ? `Art Offers${inPlace(shop)} | ${brand}` : `Art Offers | ${brand}`,
        `Offers & Discounts | ${brand}`,
      ]),
      description: `Offers at ${brand}${inPlace(shop)}: the products currently marked down, each with its price before and now.`,
    }),
    blog: () => ({
      heading: normalizeSpace(extra.blogTitle) || "Colour Journal",
      title: titleWithBrand("Colour Journal: Mixing and Choosing Colour", shop),
      description: `The Colour Journal from ${brand}: short reads on the colour wheel, warm and cool colour, mixing, value and limited palettes, newest first.`,
    }),
    about: () => ({
      heading: `About ${brand}`,
      title: fitTitle([`About ${brand} – ${SITE.kind}${inPlace(shop)}`, `About ${brand}`]),
      description: clipDescription(aboutDescription(shop)),
    }),
    contact: () => ({
      heading: `Contact ${brand}`,
      title: fitTitle([`Contact ${brand} – ${SITE.kind}${inPlace(shop)}`, `Contact ${brand}`]),
      description: clipDescription(contactDescription(shop)),
    }),
    branches: () => ({
      heading: "Our Branches",
      title: fitTitle([`${brand} Branches${inPlace(shop)} – Pharmacy Locations`, `${brand} Branches`]),
      description: clipDescription(
        (shop?.branches || []).length
          ? `Find a ${brand} branch: ${formatList(shop.branches.slice(0, 3).map((branch) => (branch.address ? `${branch.name} (${branch.address})` : branch.name)))}.`
          : `Where to find ${brand}${inPlace(shop)}.`
      ),
    }),
    prescriptions: () => ({
      heading: "Send a Prescription",
      title: fitTitle([`Send a Prescription Online${inPlace(shop)} | ${brand}`, `Send a Prescription | ${brand}`]),
      description: `Send a prescription to ${brand} online: a photo, a scan or a PDF of it, with the patient's and the prescriber's details.`,
    }),
    cookies: () => ({
      heading: "Cookie Policy",
      title: titleWithBrand("Cookie Policy", shop),
      description: `How ${brand} uses cookies and browser storage on this website, what each kind is for, and how to change your choice.`,
    }),
    security: () => ({
      heading: "Security Policy",
      title: titleWithBrand("Security Policy", shop),
      description: `What the ${brand} website does with your sign-in, your orders and the files you send through it, and what it never asks you for.`,
    }),
    "quick-order": () => ({
      heading: "Order from a List",
      title: titleWithBrand("Order from a List", shop),
      description: `Type or paste a list of what you need and have each line matched to the products ${brand} lists.`,
    }),
    wholesale: () => ({
      heading: "Trade Counter",
      title: titleWithBrand("Trade Counter", shop),
      description: `Wholesale ordering at ${brand}: type what you need and send the order at your own prices.`,
    }),
    "wholesale-orders": () => ({
      heading: "Your Orders",
      title: titleWithBrand("Trade Counter Orders", shop),
      description: `The orders a wholesale account has placed at ${brand}.`,
    }),
    "wholesale-apply": () => ({
      heading: "Apply for a Wholesale Account",
      title: fitTitle([`Apply for a Wholesale Account${inMarket(shop)} | ${brand}`, `Wholesale Account | ${brand}`]),
      description: `Pharmacies, clinics, hospitals and shops can apply to buy from ${brand} at wholesale prices. Tell us about the business and the pharmacy will reply.`,
    }),
    track: () => ({
      heading: "Track Your Order",
      title: titleWithBrand("Track Your Order", shop),
      description: `Track a ${brand} order with its tracking number and the phone number used at checkout.`,
    }),
    cart: () => ({ heading: "Your Basket", title: titleWithBrand("Your Basket", shop), description: `The products in your ${brand} basket.` }),
    checkout: () => ({ heading: "Checkout", title: titleWithBrand("Checkout", shop), description: `Complete your ${brand} order.` }),
    wishlist: () => ({ heading: "Saved for Later", title: titleWithBrand("Your Wishlist", shop), description: `Products you saved at ${brand}.` }),
    account: () => ({ heading: "Your Account", title: titleWithBrand("Your Account", shop), description: `Sign in to ${brand} to see your orders and your saved addresses.` }),
    "order-success": () => ({ heading: "Order Confirmation", title: titleWithBrand("Order Confirmation", shop), description: `The confirmation of an order placed at ${brand}.` }),
    "create-account": () => ({ heading: "Create an Account", title: titleWithBrand("Create an Account", shop), description: `Create an account with ${brand} to keep your orders in one place.` }),
    "forgot-password": () => ({ heading: "Choose a New Password", title: titleWithBrand("Forgot Your Password", shop), description: `Get a link to choose a new password for your ${brand} account.` }),
    "verify-email": () => ({ heading: "Verify Your Email", title: titleWithBrand("Verify Your Email", shop), description: `Confirm the email address on your ${brand} account.` }),
    "reset-password": () => ({ heading: "Choose a New Password", title: titleWithBrand("Reset Your Password", shop), description: `Choose a new password for your ${brand} account.` }),
    "not-found": () => ({ heading: "Page Not Found", title: titleWithBrand("Page Not Found", shop), description: `This page does not exist at ${brand}.` }),
  };
  return (table[route] || table["not-found"])();
}

export function policyPageMeta(key, shop = {}) {
  const policy = POLICY_PAGES[key];
  const brand = shopName(shop);
  const label = policy?.label || "Policy";
  // Described by its opening paragraphs, not by its date line and headings.
  const opening = readPolicy(shop?.policies?.[key])
    .blocks.filter((block) => block.type === "paragraph")
    .slice(0, 3)
    .map((block) => block.lines.join(" "));
  const text = normalizeSpace(opening.length ? opening.join(" ") : shop?.policies?.[key]);
  return {
    heading: label,
    title: titleWithBrand(label, shop),
    description: text ? clipDescription(text, DESCRIPTION_LIMIT) : `${label} of ${brand}.`,
  };
}

/* ------------------------------------------------------------------ */
/* Structured data                                                     */
/* ------------------------------------------------------------------ */

function compact(node) {
  if (Array.isArray(node)) return node.map(compact).filter((entry) => entry !== undefined);
  if (node && typeof node === "object") {
    const result = {};
    for (const [key, value] of Object.entries(node)) {
      const cleaned = compact(value);
      if (cleaned === undefined || cleaned === null || cleaned === "") continue;
      if (Array.isArray(cleaned) && !cleaned.length) continue;
      if (typeof cleaned === "object" && !Array.isArray(cleaned) && !Object.keys(cleaned).length) continue;
      result[key] = cleaned;
    }
    return result;
  }
  return node === undefined ? undefined : node;
}

function breadcrumbNode(trail = [], siteUrl = "") {
  if (trail.length < 2) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: canonicalFor(crumb.path, siteUrl),
    })),
  };
}

/**
 * The address's own pharmacy, as a local business: its name, where it is,
 * how to call it and when it is open. A search for "pharmacy in Juja" is
 * answered from exactly these facts, so only what the shop published is
 * given (shop.branch is the address's branch from RegEx).
 */
export function organisationNode(shop = {}, siteUrl = "") {
  const profiles = Object.values(shop?.socials || {}).filter(Boolean);
  const branch = shop?.branch || null;
  const hours = branch?.hours ? openingHoursNodes(branch.hours) : undefined;
  return compact({
    "@context": "https://schema.org",
    "@type": "ArtGallery",
    "@id": siteUrl ? `${siteUrl}/#studio` : undefined,
    name: shopName(shop),
    legalName: shop?.legalName,
    url: siteUrl ? `${siteUrl}/` : undefined,
    logo: shop?.logoUrl,
    image: shop?.logoUrl,
    email: branch?.email || shop?.email,
    telephone: branch?.telHref ? branch.telHref.replace(/^tel:/, "") : shop?.phone,
    address: branch?.address || branch?.town || shop?.address || shop?.city
      ? {
        "@type": "PostalAddress",
        streetAddress: branch?.address || shop?.address,
        addressLocality: branch?.town || shop?.city,
        addressRegion: shop?.county,
        addressCountry: "KE",
      }
      : undefined,
    geo: branch?.geo ? { "@type": "GeoCoordinates", latitude: branch.geo.latitude, longitude: branch.geo.longitude } : undefined,
    hasMap: branch?.mapHref,
    areaServed: shop?.city
      ? [shop.city, ...(Array.isArray(shop?.areas) ? shop.areas : [])].map((name) => ({ "@type": "Place", name }))
      : undefined,
    openingHoursSpecification: hours && hours.length ? hours : undefined,
    paymentAccepted: "M-Pesa, Cash",
    currenciesAccepted: "KES",
    sameAs: profiles,
  });
}

const SCHEMA_DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

function clock(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** branches.mjs opening hours (minutes) as schema.org OpeningHoursSpecification. */
function openingHoursNodes(week = {}) {
  const nodes = [];
  for (const [day, periods] of Object.entries(week || {})) {
    for (const [opens, closes] of periods || []) {
      nodes.push({ "@type": "OpeningHoursSpecification", dayOfWeek: SCHEMA_DAYS[day], opens: clock(opens), closes: clock(closes) });
    }
  }
  return nodes;
}

export function websiteNode(shop = {}, siteUrl = "") {
  return compact({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": siteUrl ? `${siteUrl}/#website` : undefined,
    name: shopName(shop),
    url: siteUrl ? `${siteUrl}/` : undefined,
    // The header's search box opens this address — see /products.
    potentialAction: siteUrl
      ? {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${siteUrl}/products?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      }
      : undefined,
  });
}

function itemListNode(name, products = [], siteUrl = "") {
  const items = products.filter((product) => product?.name).slice(0, 24);
  if (!items.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: product.name,
      url: canonicalFor(buildItemLink(product), siteUrl),
    })),
  };
}

function webPageNode({ title, description, path, shop, siteUrl, type = "WebPage" }) {
  return compact({
    "@context": "https://schema.org",
    "@type": type,
    name: title,
    description,
    url: canonicalFor(path, siteUrl),
    isPartOf: siteUrl ? { "@type": "WebSite", "@id": `${siteUrl}/#website`, name: shopName(shop), url: `${siteUrl}/` } : undefined,
  });
}

/**
 * A product's nodes. RegEx's own are preferred — they carry the barcode as a
 * GTIN and are built from the payload the page was handed — with two repairs:
 * an offer at zero is dropped (an unpriced product is not being given away),
 * and a description and image are added where RegEx left them out and the
 * storefront has them.
 */
export function productNodes(product = {}, { siteUrl = "", description = "", categoryPath = "" } = {}) {
  const url = canonicalFor(buildItemLink(product), siteUrl);
  const provided = Array.isArray(product?.seo?.jsonld) ? product.seo.jsonld.filter((node) => node && typeof node === "object") : [];
  const trail = [
    { name: "Home", path: "/" },
    ...(product.categoryName && categoryPath ? [{ name: product.categoryName, path: categoryPath }] : []),
    { name: product.name, path: buildItemLink(product) },
  ];

  const providedProduct = provided.find((node) => node["@type"] === "Product");
  if (providedProduct) {
    const repaired = { ...providedProduct };
    if (repaired.offers && !(Number(repaired.offers.price) > 0)) delete repaired.offers;
    if (!repaired.description && description) repaired.description = description;
    if (!repaired.image && product.images?.length) repaired.image = product.images;
    if (!repaired.url) repaired.url = url;
    return [compact(repaired), breadcrumbNode(trail, siteUrl)].filter(Boolean);
  }

  const priced = Number(product.price) > 0;
  const node = compact({
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description,
    url,
    image: product.images,
    sku: product.sku,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    category: product.categoryName,
    aggregateRating: product.reviewCount > 0 && product.rating
      ? { "@type": "AggregateRating", ratingValue: product.rating, reviewCount: product.reviewCount }
      : undefined,
    offers: priced
      ? {
        "@type": "Offer",
        priceCurrency: product.currency || "KES",
        price: Number(product.price).toFixed(2),
        // Availability is stated only when the shop discloses stock.
        availability: product.inStock === null || product.inStock === undefined
          ? undefined
          : product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        url,
      }
      : undefined,
  });
  return [node, breadcrumbNode(trail, siteUrl)].filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* The answer for a page                                               */
/* ------------------------------------------------------------------ */

/**
 * Everything the <head> of a page needs, and its h1.
 *
 * @param {object} input
 * @param {object} input.route      parseLocation() result
 * @param {string} input.siteUrl    the site's origin, e.g. https://shop.example ("" if unknown)
 * @param {object} input.shop       shopFacts()
 * @param {object} [input.product]  productView() for a product page
 * @param {object} [input.category] categoryView() for a category page
 * @param {Array}  [input.products] the products listed on the page
 * @param {object} [input.blog]     blogView() for an article
 * @param {object} [input.apiSeo]   the `seo` block RegEx returned for this page's record
 * @param {object} [input.overrides] GET /public/seo/overrides
 * @param {boolean} [input.missing] the record this address names does not exist
 * @param {boolean} [input.empty]   the page exists but has nothing on it
 */
export function resolveSeo(input = {}) {
  const {
    route = { route: "home", path: "/" },
    siteUrl = "",
    shop = {},
    product = null,
    category = null,
    products = [],
    blog = null,
    apiSeo = null,
    overrides = null,
    missing = false,
    empty = false,
    categoryNames = [],
    shippingLabels = [],
    blogTitle = "",
  } = input;

  // What the page turns out to be. It starts as what the address says and
  // becomes "not-found" when the record the address names is not there.
  let kind = missing ? "not-found" : route.route;
  const path = route.path || "/";
  const brand = shopName(shop);
  let heading = "";
  let title = "";
  let description = "";
  let type = "website";
  let image = shop?.logoUrl || "";
  let jsonld = [];
  let trail = [{ name: "Home", path: "/" }];
  let canonicalPath = path;
  let indexable = routeIsIndexable(route) && !missing && !empty;

  if (kind === "home") {
    heading = homeHeading(shop);
    title = homeTitle(shop);
    description = homeDescription(shop, { categoryNames, shippingLabels });
    canonicalPath = "/";
    const provided = Array.isArray(apiSeo?.jsonld) ? apiSeo.jsonld.filter((node) => node && typeof node === "object") : [];
    jsonld = [
      ...(provided.length ? provided.map(compact) : [organisationNode(shop, siteUrl)]),
      websiteNode(shop, siteUrl),
      itemListNode("Latest products", products, siteUrl),
    ].filter(Boolean);
  } else if (kind === "product" && product) {
    heading = product.name;
    title = productTitle(product, shop);
    description = productDescriptionMeta(product, shop);
    type = "product";
    image = product.image || image;
    canonicalPath = buildItemLink(product);
    const categoryPath = product.categoryName ? buildCategoryLink(product.categorySlug ? { slug: product.categorySlug, name: product.categoryName } : product.categoryName) : "";
    trail = [
      { name: "Home", path: "/" },
      ...(product.categoryName ? [{ name: product.categoryName, path: categoryPath }] : []),
      { name: product.name, path: canonicalPath },
    ];
    jsonld = productNodes(product, { siteUrl, description, categoryPath });
  } else if (kind === "category" && category) {
    heading = category.name;
    title = categoryTitle(category, shop);
    description = categoryDescriptionMeta(category, shop, products);
    image = category.image || products.find((entry) => entry?.image)?.image || image;
    canonicalPath = buildCategoryLink(category);
    trail = [{ name: "Home", path: "/" }, { name: category.name, path: canonicalPath }];
    jsonld = [
      webPageNode({ title: category.name, description, path: canonicalPath, shop, siteUrl, type: "CollectionPage" }),
      itemListNode(category.name, products, siteUrl),
      breadcrumbNode(trail, siteUrl),
    ].filter(Boolean);
  } else if (kind === "article" && blog) {
    heading = blog.title;
    title = titleWithBrand(blog.title, shop);
    description = clipDescription(blog.excerpt || blog.text || `${blog.title} – from ${brand}.`, DESCRIPTION_LIMIT);
    type = "article";
    image = blog.image || image;
    canonicalPath = buildBlogPostLink(blog);
    trail = [{ name: "Home", path: "/" }, { name: "Colour Journal", path: "/blog" }, { name: blog.title, path: canonicalPath }];
    const provided = Array.isArray(apiSeo?.jsonld) ? apiSeo.jsonld.filter((node) => node && typeof node === "object") : [];
    jsonld = provided.length
      ? [...provided.map(compact), breadcrumbNode(trail, siteUrl)].filter(Boolean)
      : [
        compact({
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: blog.title,
          description,
          image: blog.image,
          datePublished: blog.postedAt,
          // RegEx names the dashboard account that saved the post ("admin"), not a writer: the pharmacy is the author.
          author: { "@type": "Organization", name: brand },
          publisher: { "@type": "Organization", name: brand, logo: shop?.logoUrl ? { "@type": "ImageObject", url: shop.logoUrl } : undefined },
          mainEntityOfPage: canonicalFor(canonicalPath, siteUrl),
        }),
        breadcrumbNode(trail, siteUrl),
      ].filter(Boolean);
    // An article opened by its number is the same page as its slug address.
    if (blog.slug && String(route.slug) !== blog.slug) indexable = false;
  } else if (kind === "policy" && shop?.policies?.[route.policy]) {
    const meta = policyPageMeta(route.policy, shop);
    ({ heading, title, description } = meta);
    trail = [{ name: "Home", path: "/" }, { name: heading, path }];
    jsonld = [webPageNode({ title: heading, description, path, shop, siteUrl }), breadcrumbNode(trail, siteUrl)].filter(Boolean);
  } else {
    // Fixed pages — and anything whose record is missing, which is "not-found".
    const known = ["products", "offers", "blog", "about", "contact", "branches", "prescriptions", "quick-order", "wholesale", "wholesale-orders", "wholesale-apply", "cookies", "security", "track", "cart", "checkout", "wishlist", "account", "order-success", "create-account", "forgot-password", "verify-email", "reset-password"];
    const page = known.includes(kind) ? kind : "not-found";
    const meta = staticPageMeta(page, shop, { query: route.query, blogTitle });
    ({ heading, title, description } = meta);
    if (page === "not-found") {
      kind = "not-found";
      indexable = false;
    } else {
      trail = [{ name: "Home", path: "/" }, { name: page === "products" && route.query ? "All Products" : heading, path }];
      const pageType = page === "about" ? "AboutPage" : page === "contact" ? "ContactPage" : ["products", "offers", "blog"].includes(page) ? "CollectionPage" : "WebPage";
      jsonld = [
        webPageNode({ title: heading, description, path, shop, siteUrl, type: pageType }),
        ["products", "offers"].includes(page) ? itemListNode(heading, products, siteUrl) : null,
        breadcrumbNode(trail, siteUrl),
      ].filter(Boolean);
    }
  }

  // The owner's own words, where they wrote any for this page.
  const owner = kind === "not-found" ? null : ownerText(apiSeo) || overrideFor(overrides, canonicalPath) || overrideFor(overrides, path);
  if (owner?.title) title = owner.title;
  if (owner?.description) description = clipDescription(owner.description, DESCRIPTION_LIMIT);

  const canonical = canonicalFor(canonicalPath, siteUrl);
  return {
    kind,
    heading,
    title,
    description,
    canonical: kind === "not-found" ? "" : canonical,
    robots: indexable ? "index, follow, max-image-preview:large" : "noindex, follow",
    indexable,
    type,
    image: absoluteUrl(image, siteUrl),
    siteName: brand,
    jsonld,
    breadcrumbs: trail,
    ownerTitle: Boolean(owner?.title),
  };
}

/**
 * The tags a resolved page puts in <head>, as data: the server prints them and
 * the app applies the same list to the live document.
 */
export function headTags(seo = {}) {
  const tags = [];
  const meta = (attribute, key, content) => {
    if (content) tags.push({ tag: "meta", attrs: { [attribute]: key, content } });
  };
  meta("name", "description", seo.description);
  meta("name", "robots", seo.robots);
  if (seo.canonical) tags.push({ tag: "link", attrs: { rel: "canonical", href: seo.canonical } });
  meta("property", "og:site_name", seo.siteName);
  meta("property", "og:type", seo.type === "article" ? "article" : seo.type === "product" ? "product" : "website");
  meta("property", "og:title", seo.title);
  meta("property", "og:description", seo.description);
  meta("property", "og:url", seo.canonical);
  meta("property", "og:image", seo.image);
  meta("name", "twitter:card", seo.image ? "summary_large_image" : "summary");
  meta("name", "twitter:title", seo.title);
  meta("name", "twitter:description", seo.description);
  meta("name", "twitter:image", seo.image);
  for (const [property, content] of Object.entries(seo.extraMeta || {})) {
    meta(property.startsWith("twitter:") ? "name" : "property", property, content);
  }
  return tags;
}
