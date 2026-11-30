/**
 * What each page needs from the shop, read the same way on the server and in
 * the browser.
 *
 * A loader is given `read(path)`, which answers the data of a 200 from the
 * shop's public API or null. On the server that is the remembered upstream
 * (server/upstream.mjs) with this site's own address attached; in the browser
 * it is a fetch of /api on this site, which adds the key. The page the server
 * writes and the page the browser moves to next are therefore made of the
 * same answers, and cannot disagree about what a product costs or where it
 * is in stock.
 *
 * A loader never throws for a missing answer: a page with nothing to show
 * says so; only a product or category that does not exist is a 404.
 */
import { BRANDS, DEFAULT_BRAND } from "./brands.mjs";
import { branchesFrom } from "./branches.mjs";
import { cardFrom, priceText } from "./cards.mjs";
import { categoryView, listOf, productView } from "./catalog.mjs";
import { STOREFRONT_PATHS } from "./routes.mjs";
import { ownContent, shopFacts } from "./shop.mjs";
import { stockByBranch } from "./stock.mjs";

export const PER_PAGE = 24;
const PATHS = `paths=${encodeURIComponent(STOREFRONT_PATHS)}`;

/** The answers every page is made of: the shop, its branch (the studio), its collections. */
export async function loadCommon(read) {
  const [company, content, stores, categories, checkoutConfig] = await Promise.all([
    read("/public/company"),
    read("/public/storefront/content"),
    read("/public/stores"),
    read("/public/categories"),
    read("/public/checkout/config"),
  ]);
  const [sample, firstPage] = await Promise.all([
    // One product is enough to know whether RegEx publishes stock per pharmacy.
    read("/public/products?page=1&per_page=1"),
    // The shop's first page, the same address the home page reads first, so
    // the two share the cache: is anything on it marked down?
    read(`/public/products?${query({ page: 1, per_page: PER_PAGE })}`),
  ]);
  const first = listOf(sample, "products")[0];
  const keepsBranchStock = Array.isArray(first?.stock_by_store) && first.stock_by_store.length > 0;
  const hasOffers = listOf(firstPage, "products").some((product) => isReduced(productView(product)));
  return { company, content: ownContent(content), stores, categories, checkoutConfig, keepsBranchStock, hasOffers };
}

/**
 * A product shown with a former price: one whose old price is above its
 * price. A prescription-only medicine is never shown as an offer.
 */
function isReduced(view) {
  return !view.requiresPrescription && Boolean(view.oldPrice);
}

/** The shop as the pages use it, from loadCommon's answers, for one address. */
export function shopFrom(common = {}, { brandKey = DEFAULT_BRAND, now = Date.now() } = {}) {
  const branches = branchesFrom(common.stores, { homeKey: BRANDS[brandKey] ? brandKey : DEFAULT_BRAND, now });
  const facts = shopFacts({ company: common.company, storefrontContent: common.content, stores: listOf(common.stores, "stores") });
  const categories = listOf(common.categories, "categories").map((category) => categoryView(category)).filter((category) => category.name);
  // Whether the shop keeps stock per pharmacy: its checkout configuration
  // lists the pharmacies with their own stock policy, or its products carry
  // stock_by_store (seen on the first page read).
  const keepsBranchStock = Boolean(common.keepsBranchStock);
  return {
    branches,
    facts,
    categories,
    content: common.content || null,
    checkoutConfig: common.checkoutConfig || null,
    keepsBranchStock,
    // Whether the shop's first page has a product marked down: the "Offers" links.
    hasOffers: Boolean(common.hasOffers),
  };
}

/** A product list answer as cards (docs/ui-contract.md), with stock per pharmacy. */
export function productsFrom(payload, branches = []) {
  return listOf(payload, "products").map((product) => cardFrom(withStock(product, branches)));
}

/** The full view of a product, with its stock per pharmacy. */
export function withStock(product, branches = []) {
  return { ...productView(product), stock: stockByBranch(product, branches) };
}

/**
 * How a list answer counts its pages and products: RegEx puts `page`, `pages`,
 * `per_page` and `total` at the top of the answer; the preview stub (and other
 * APIs) nest them as `pagination` or `meta`. Reading only the nested form made
 * every real list one page long, with no way to the next.
 */
function paging(payload) {
  return payload?.pagination || payload?.meta || payload || {};
}

function pageCount(payload) {
  const pagination = paging(payload);
  const pages = Number(pagination.pages ?? pagination.total_pages ?? pagination.last_page);
  return Number.isFinite(pages) && pages > 0 ? pages : 1;
}

/**
 * The words RegEx searched for instead of the shopper's, or "". A search that
 * finds nothing as typed is rewritten in the shop's own words ("vasline" ->
 * "vaseline") and its answer says so in `search.corrected`.
 */
export function correctedFrom(payload) {
  const corrected = payload?.search?.corrected;
  return typeof corrected === "string" ? corrected.trim() : "";
}

function query(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  return search.toString();
}

/**
 * The data of one page: `{ status, page }`. `status` is 200, or 404 for a
 * product, category or article that is not there.
 */
export async function loadPage(route = {}, read, { branches = [], categories = [], facts = null } = {}) {
  switch (route.route) {
    case "policy":
      // A policy the shop has not written is not a page: 404, so it is never
      // indexed as an empty one (the page itself already draws Not found).
      return facts?.policies?.[route.policy] ? { status: 200, page: {} } : { status: 404, page: null };
    case "home": {
      // What the home page's rows are made of. Each is the shop's own answer;
      // a row with nothing in it is left off the page, never filled in.
      const [latest, featured, popular, carousel, blogs] = await Promise.all([
        read(`/public/products?${query({ page: 1, per_page: PER_PAGE })}`),
        read(`/public/products?${query({ page: 1, per_page: 12, featured: "true" })}`),
        read(`/public/products/popular?${query({ limit: 12 })}`),
        read("/public/carousel"),
        read(`/public/blogs?${query({ per_page: 3 })}`),
      ]);
      const shelf = productsFrom(latest, branches);
      const picks = productsFrom(featured, branches);
      const popularCards = listOf(popular, "items")
        .filter((item) => item && item.id !== undefined && item.name)
        .map((product) => cardFrom(withStock(product, branches)));
      const total = Number(paging(latest).total);
      // A row that sells is promotion, and prescription-only medicines are
      // never promoted (Kenyan rules): they are found by search or category.
      const forSale = (cards) => cards.filter((card) => !card.requiresPrescription);
      const slides = listOf(carousel, "carousel").filter((slide) => slide.title || slide.image_url);
      return {
        status: 200,
        page: {
          shelf,
          picks: picks.length ? picks : shelf.slice(0, 12),
          // Best sellers: what sells, else what the shop features, else the newest.
          bestSellers: forSale(popularCards.length ? popularCards : picks.length ? picks : shelf).slice(0, 12),
          newIn: forSale(shelf).slice(0, 12),
          onOffer: forSale(shelf.concat(picks)).filter((card, index, all) => card.wasText && all.findIndex((other) => other.id === card.id) === index).slice(0, 12),
          // RegEx's carousel (Website Manager → Carousel): { id, title, caption,
          // image_url, cover_photo_url, link, category_id, offer fields }.
          slides,
          articles: listOf(blogs, "blogs").slice(0, 3),
          total: Number.isFinite(total) ? total : shelf.length,
        },
      };
    }
    case "products":
    case "offers": {
      const answer = await read(
        `/public/products?${query({ page: route.page || 1, per_page: PER_PAGE, q: route.query || undefined })}`,
      );
      return {
        status: 200,
        page: {
          products: productsFrom(answer, branches),
          pages: pageCount(answer),
          query: route.query || "",
          corrected: route.query ? correctedFrom(answer) : "",
          pageNumber: route.page || 1,
        },
      };
    }
    case "category": {
      const category = categories.find((item) => item.slug === route.slug);
      const record = category ? null : await read(`/public/categories/by-slug/${encodeURIComponent(route.slug)}?${PATHS}`);
      const found = category || (record ? categoryView(record.category || record) : null);
      if (!found || !found.id) return { status: 404, page: null };
      const answer = await read(`/public/products?${query({ category_id: found.id, page: route.page || 1, per_page: PER_PAGE })}`);
      return {
        status: 200,
        page: { category: found, products: productsFrom(answer, branches), pages: pageCount(answer), pageNumber: route.page || 1 },
      };
    }
    case "product": {
      const answer = await read(`/public/products/by-slug/${encodeURIComponent(route.slug)}?${PATHS}`);
      const record = answer?.product || answer;
      if (!record || !record.id) return { status: 404, page: null };
      const product = withStock(record, branches);
      product.card = cardFrom(product);
      const sameShelf = product.categoryId
        ? productsFrom(await read(`/public/products?${query({ category_id: product.categoryId, page: 1, per_page: 12 })}`), branches)
        : [];
      return { status: 200, page: { product, related: sameShelf.filter((item) => item.id !== product.id).slice(0, 8) } };
    }
    case "blog": {
      const answer = await read(`/public/blogs?${query({ per_page: 24 })}`);
      return { status: 200, page: { articles: listOf(answer, "blogs") } };
    }
    case "article": {
      let answer = await read(`/public/blogs/by-slug/${encodeURIComponent(route.slug)}?${PATHS}`);
      // A post saved without a slug (RegEx's create route set none before) is linked by its number.
      if (!(answer?.blog || answer)?.id && /^\d+$/.test(route.slug)) answer = await read(`/public/blogs/${route.slug}`);
      const article = answer?.blog || answer;
      if (!article || !article.id) return { status: 404, page: null };
      // What the post is about, to buy: the shelf it was filed under ("Shop this topic").
      const products = article.category_id
        ? productsFrom(await read(`/public/products?${query({ category_id: article.category_id, page: 1, per_page: 8 })}`), branches)
        : [];
      return { status: 200, page: { article, products } };
    }
    case "not-found":
      return { status: 404, page: null };
    default:
      return { status: 200, page: {} };
  }
}
