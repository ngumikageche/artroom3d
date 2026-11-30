/**
 * Every address this storefront answers, in one place.
 *
 * The browser's router, the server that decides between a page and a 404,
 * the head tags and the sitemap all read this file, so they cannot disagree
 * about what an address is.
 *
 * The words follow RegEx's own link vocabulary (/products, /category/<slug>,
 * /product/<slug>, /offers, /blog/<slug>): a button the shop sets up in the
 * dashboard — a slide, an advert, a footer link — is written in those words
 * and must land on a real page here.
 */
import { slugify } from "./text.mjs";

/**
 * This storefront's routes as RegEx needs to be told them, so the sitemap,
 * the merchant feed and the RSS feed it builds use the addresses served here.
 * An empty value means "no page of this kind".
 */
export const STOREFRONT_PATHS = "product:product,category:category,blog:blog,portfolio:";

/**
 * Shop policies, by address: the first three as published in RegEx (Website
 * Manager → Terms); terms and conditions only once the owner has written them.
 */
export const POLICY_PAGES = {
  privacy: { key: "privacy", path: "/privacy", label: "Privacy policy" },
  returns: { key: "returns", path: "/returns", label: "Returns policy" },
  delivery: { key: "delivery", path: "/delivery", label: "Delivery" },
  terms: { key: "terms", path: "/terms", label: "Terms and conditions" },
};

/**
 * Pages with one fixed address. `index: false` marks the pages that belong to
 * the visitor rather than to the shop (a basket, an account, an order), which
 * are served but never offered to a search engine.
 */
export const FIXED_ROUTES = {
  "/": { route: "home", index: true },
  "/products": { route: "products", index: true },
  "/offers": { route: "offers", index: true },
  "/about": { route: "about", index: true },
  "/contact": { route: "contact", index: true },
  "/blog": { route: "blog", index: true },
  "/cookies": { route: "cookies", index: true },
  "/cart": { route: "cart", index: false },
  "/checkout": { route: "checkout", index: false },
  "/track": { route: "track", index: false },
  "/account": { route: "account", index: false },
  "/account/create": { route: "create-account", index: false },
  "/account/verify-email": { route: "verify-email", index: false },
  "/account/forgot-password": { route: "forgot-password", index: false },
  "/account/reset-password": { route: "reset-password", index: false },
  ...Object.fromEntries(Object.values(POLICY_PAGES).map((page) => [page.path, { route: "policy", policy: page.key, index: true }])),
};

/** Other spellings people and old links use, sent to the address served. */
const ALIASES = {
  "/shop": "/products",
  "/home": "/",
  "/journal": "/blog",
  "/colour-journal": "/blog",
  "/collections": "/products",
  "/basket": "/cart",
  "/privacy-policy": "/privacy",
  "/return-policy": "/returns",
  "/login": "/account",
  "/signin": "/account",
  "/sign-in": "/account",
  "/register": "/account/create",
  "/signup": "/account/create",
  "/sign-up": "/account/create",
};

/** Where an alias should go, or "". */
export function aliasFor(pathname = "/") {
  const clean = String(pathname || "/").replace(/\/+$/, "") || "/";
  return Object.hasOwn(ALIASES, clean) ? ALIASES[clean] : "";
}

const SLUG = /^[a-z0-9][a-z0-9._~-]{0,199}$/i;

/**
 * An address read as a page: `{ route, slug?, query, page, index }`, or
 * `{ route: "not-found" }`.
 */
export function parseLocation(pathname = "/", search = "") {
  const params = new URLSearchParams(search || "");
  const path = String(pathname || "/").replace(/\/+$/, "") || "/";
  const query = (params.get("q") || "").trim().slice(0, 120);
  const page = Math.max(1, Math.min(500, Number.parseInt(params.get("page") || "1", 10) || 1));

  if (Object.hasOwn(FIXED_ROUTES, path)) {
    const fixed = FIXED_ROUTES[path];
    // A search is a visitor's own question, not a page of the shop's.
    const index = fixed.index && !(fixed.route === "products" && (query || page > 1));
    return { ...fixed, path, query, page, index };
  }
  const match = /^\/(product|category|blog)\/([^/]+)$/.exec(path);
  if (match) {
    let slug;
    try {
      slug = decodeURIComponent(match[2]);
    } catch {
      return { route: "not-found", path, index: false };
    }
    if (!SLUG.test(slug)) return { route: "not-found", path, index: false };
    const route = match[1] === "blog" ? "article" : match[1];
    return { route, slug, path, query, page, index: page === 1 };
  }
  return { route: "not-found", path, index: false };
}

export function buildProductLink(product) {
  const slug = product?.slug || (product?.id ? String(product.id) : "");
  return slug ? `/product/${encodeURIComponent(slug)}` : "/products";
}

export function buildCategoryLink(category) {
  const slug = category?.slug || slugify(category?.name || "");
  return slug ? `/category/${encodeURIComponent(slug)}` : "/products";
}

export function buildArticleLink(article) {
  const slug = article?.slug || (article?.id ? String(article.id) : "");
  return slug ? `/blog/${encodeURIComponent(slug)}` : "/blog";
}

export function buildSearchLink(query = "") {
  const text = String(query || "").trim();
  return text ? `/products?q=${encodeURIComponent(text)}` : "/products";
}

/**
 * A link the shop wrote in the dashboard, made safe to put in an href: a path
 * on this site, an https:// address elsewhere, or a tel:/mailto:/WhatsApp
 * link. Anything else (javascript:, data:, a protocol-relative //host) is "".
 */
export function storefrontLink(link = "") {
  const text = String(link || "").trim();
  if (!text) return "";
  if (text.startsWith("/") && !text.startsWith("//") && !text.startsWith("/\\")) {
    const [pathname, rest = ""] = text.split(/(?=[?#])/);
    const alias = aliasFor(pathname);
    return alias ? `${alias}${rest}` : text;
  }
  if (/^https:\/\/[^\s/]+/i.test(text)) return text;
  if (/^(tel|mailto):[^\s]+$/i.test(text)) return text;
  return "";
}

export const buildHomeLink = () => "/";
export const buildProductsLink = () => "/products";
export const buildOffersLink = () => "/offers";
export const buildAboutLink = () => "/about";
export const buildContactLink = () => "/contact";
export const buildBlogLink = () => "/blog";
export const buildCartLink = () => "/cart";
export const buildCheckoutLink = () => "/checkout";
export const buildTrackOrderLink = () => "/track";
export const buildAccountLink = () => "/account";
export const buildCreateAccountLink = () => "/account/create";
export const buildForgotPasswordLink = () => "/account/forgot-password";

/**
 * Where to go once signed in, from an address's ?next= ("/checkout"): a page
 * of this site only, never another site ("//elsewhere", "https://…"), and
 * never the API; "" when there is none.
 */
export function nextPage(url = "") {
  const next = new URLSearchParams(String(url).split("?")[1] || "").get("next") || "";
  return /^\/(?![/\\])[^\s]*$/.test(next) && !/^\/(api|events|webhooks)(\/|$)/.test(next) ? next : "";
}
export const buildCookiePolicyLink = () => "/cookies";
export const buildPolicyLink = (key) => POLICY_PAGES[key]?.path || "/";
