/**
 * One page, written in full before it is sent.
 *
 * For a request on one of the shop's addresses this reads what the page needs
 * from the shop (the same loaders the browser uses, through the remembered
 * upstream), renders the app to HTML with that data, and works out the
 * page's head: title, description, canonical address, robots, link preview
 * and structured data, all in the words of the address's own pharmacy.
 *
 * A search engine, a WhatsApp link preview and a slow phone therefore all get
 * the real page, and the browser takes it over from `initial` without
 * drawing anything differently.
 */
import { BRANDS, DEFAULT_BRAND } from "../src/shared/brands.mjs";
import { cardFrom } from "../src/shared/cards.mjs";
import { blogView } from "../src/shared/catalog.mjs";
import { loadCommon, loadPage, shopFrom } from "../src/shared/loaders.mjs";
import { aliasFor, parseLocation } from "../src/shared/routes.mjs";
import { describedShelves, headTags, resolveSeo } from "../src/shared/seo.mjs";
import { escapeHtml, safeJson } from "../src/shared/text.mjs";

/** The head tags as HTML. Every value is escaped; JSON-LD goes through safeJson. */
export function headHtml(seo, { brand, origin }) {
  const lines = [`<title>${escapeHtml(seo.title || brand.name)}</title>`];
  for (const { tag, attrs } of headTags(seo)) {
    const attributes = Object.entries(attrs)
      .map(([key, value]) => `${key}="${escapeHtml(String(value))}"`)
      .join(" ");
    lines.push(`<${tag} ${attributes}>`);
  }
  lines.push(`<meta name="theme-color" content="${escapeHtml(brand.themeColor)}">`);
  lines.push(`<link rel="icon" href="${escapeHtml(brand.icon)}" type="image/png">`);
  lines.push(`<link rel="apple-touch-icon" href="${escapeHtml(brand.icon)}">`);
  lines.push(`<link rel="manifest" href="/site.webmanifest">`);
  for (const node of seo.jsonld || []) {
    lines.push(`<script type="application/ld+json">${safeJson(node)}</script>`);
  }
  if (origin) lines.push(`<meta property="og:locale" content="en_KE">`);
  return lines.join("\n    ");
}

/** The shop as the SEO module describes it, for one address. */
export function seoShop(shop, brand, origin) {
  const branch = shop.branches.find((item) => item.code === brand.key) || null;
  return {
    ...shop.facts,
    name: brand.name,
    city: brand.town,
    county: brand.county,
    areas: brand.areas,
    country: "Kenya",
    market: "Kenya",
    logoUrl: origin ? `${origin}${brand.logo.onLight.src}` : brand.logo.onLight.src,
    branch,
    phone: branch?.phone || shop.facts.phone,
    address: branch?.address || shop.facts.address,
  };
}

export function createPages({ upstream, getRender, features = {} }) {
  const readFor = (origin) => (path) => upstream.read(path, { origin });

  async function common(origin) {
    return loadCommon(readFor(origin));
  }

  /**
   * `{ kind: "redirect", location }` or
   * `{ kind: "page", status, headers, head, body, config, brand }` for a
   * request. `headers` is only set when the shop could not be read at all.
   */
  async function resolve(pathname, search, { brandKey, origin, sites }) {
    const alias = aliasFor(pathname);
    if (alias) return { kind: "redirect", location: `${alias}${search || ""}`, status: 301 };

    const brand = BRANDS[brandKey] || BRANDS[DEFAULT_BRAND];
    const route = parseLocation(pathname, search);
    const now = Date.now();
    const read = readFor(origin);
    const commonData = await common(origin);
    const shop = shopFrom(commonData, { brandKey: brand.key, now });
    const { status, page } = await loadPage(route, read, shop);
    const url = `${pathname}${search || ""}`;
    const initial = { brandKey: brand.key, sites, url, route, common: commonData, page, status, now, features };

    const facts = seoShop(shop, brand, origin);
    const seo = resolveSeo({
      route,
      siteUrl: origin,
      shop: facts,
      product: route.route === "product" && page?.product ? page.product : null,
      category: route.route === "category" && page?.category ? page.category : null,
      products: (page?.products || page?.shelf || []).map((card) => ({ ...card, image: card.image?.photo ? card.image.src : "" })),
      blog: route.route === "article" && page?.article ? blogView(page.article) : null,
      apiSeo: page?.product?.seo || page?.article?.seo || null,
      missing: status === 404,
      empty: route.route === "category" && page && !(page.products || []).length,
      categoryNames: describedShelves(shop.categories),
    });

    // Neither the company nor the shelves came back: the API is away, or is
    // refusing the key. That is not a shop with nothing in it, and must not be
    // told to a search engine as one: a 200 is indexed as it stands and a 404
    // drops a product that is there. The page is still written, with the app,
    // so a visitor has a working shop the moment the API is back. (An address
    // that is no page of the shop stays a 404 either way.)
    const unreachable = !commonData.company && !commonData.categories && route.route !== "not-found";

    const render = await getRender();
    return {
      kind: "page",
      status: unreachable ? 503 : status,
      headers: unreachable ? { "Retry-After": "120" } : undefined,
      head: headHtml(seo, { brand, origin }),
      body: render(initial),
      config: initial,
      brand: brand.key,
    };
  }

  return { common, resolve };
}

export { cardFrom };
