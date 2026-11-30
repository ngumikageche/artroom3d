/**
 * What the shop has said about itself, gathered from the three places RegEx
 * keeps it: the company record (/public/company), the storefront content
 * document (/public/storefront/content) and the branch list (/public/stores).
 *
 * Nothing here has a default. A shop with no phone number has no phone number:
 * the contact page then leaves the line out, where this template used to print
 * "+254 700 123 456" and "support@onlinepharmacy.example" on a live pharmacy.
 */
import { buildAboutLink, buildBlogLink, buildContactLink, buildTrackOrderLink } from "./routes.mjs";
import { normalizeSpace, safeHttpUrl, stripHtml, whatsappDigits, withScheme } from "./text.mjs";

const SOCIAL_KEYS = ["facebook", "instagram", "twitter", "x", "tiktok", "youtube", "linkedin"];

function firstText(...values) {
  for (const value of values) {
    const text = normalizeSpace(value);
    if (text) return text;
  }
  return "";
}

/** The inner content document, whichever envelope it arrived in. */
export function contentDocument(storefrontContent) {
  const doc = storefrontContent?.content;
  return doc && typeof doc === "object" ? doc : {};
}

/**
 * The content document with only what the shop itself wrote left in it.
 *
 * RegEx answers /public/storefront/content with the shop's document laid over
 * its own defaults, so a shop that has never opened Website Manager still
 * "says" a great deal: a top bar reading "Fresh offers and trusted pharmacy
 * essentials", tiles promising "Easy returns" and "Free collection", a rail
 * called "Best Sellers", cards for "Anxiety Support". None of it is the shop's
 * word, and printed on its site all of it reads as the shop's promise.
 *
 * RegEx also says which values the shop did write — `customised`, a list of
 * dotted paths, where a list or a single value counts whole. Everything not on
 * that list is taken out here, once, where the document comes in; after that a
 * page that prints a line from it is printing the shop's own, and one that
 * finds nothing falls back to this template's plain wording or leaves the
 * line out.
 *
 * A payload with no `customised` list at all (an older RegEx) cannot be told
 * apart this way and is left as it came.
 */
export function ownContent(storefrontContent) {
  if (!storefrontContent || typeof storefrontContent !== "object") return storefrontContent;
  if (!Array.isArray(storefrontContent.customised)) return storefrontContent;
  const listed = new Set(storefrontContent.customised.map(String));
  const walk = (value, path) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const kept = {};
      for (const [key, item] of Object.entries(value)) {
        const own = walk(item, path ? `${path}.${key}` : key);
        if (own !== undefined) kept[key] = own;
      }
      return kept;
    }
    return listed.has(path) ? value : undefined;
  };
  return { ...storefrontContent, content: walk(contentDocument(storefrontContent), "") };
}

export function socialAccounts(company = {}, contact = {}) {
  const merged = {
    ...(contact?.social_links || {}),
    ...(contact?.social_accounts || {}),
    ...(company?.social_links || {}),
    ...(company?.social_accounts || {}),
  };
  const result = {};
  for (const key of SOCIAL_KEYS) {
    const url = safeHttpUrl(withScheme(merged[key] || ""));
    if (url) result[key === "x" ? "twitter" : key] = url;
  }
  return result;
}

/**
 * Countries this template can name from a currency code. A price in Kenya
 * shillings is a price in Kenya; that much the currency does say. Anything not
 * listed says nothing, and the page then names no country.
 */
const CURRENCY_MARKETS = { KES: "Kenya", UGX: "Uganda", TZS: "Tanzania", RWF: "Rwanda" };
const DIALLING_CODES = { Kenya: "254", Uganda: "256", Tanzania: "255", Rwanda: "250" };

export function marketName(company = {}, currency = "") {
  const country = normalizeSpace(company?.country);
  if (country) return country.length === 2 ? { KE: "Kenya", UG: "Uganda", TZ: "Tanzania", RW: "Rwanda" }[country.toUpperCase()] || "" : country;
  return CURRENCY_MARKETS[String(currency || "").toUpperCase()] || "";
}

/** One description of the shop for everything that prints its details. */
export function shopFacts({ company = null, storefrontContent = null, stores = [], currency = "" } = {}) {
  const details = company || {};
  const contact = storefrontContent?.contact || {};
  const doc = contentDocument(storefrontContent);
  const branches = (Array.isArray(stores) ? stores : []).filter((store) => store && store.is_active !== false);
  const primary = branches[0] || null;

  const name = firstText(details.company_name, details.name, details.legal_name);
  const phone = firstText(details.phone, contact.phone, primary?.phone);
  // A number typed in its local form ("07…") is only a WhatsApp address once
  // the country's code is put in front of it — and which code that is depends
  // on where the shop is. Where that is not known, such a number is not
  // turned into a link to whoever holds it in Kenya.
  const market = marketName(details, currency);
  const whatsapp = whatsappDigits(firstText(details.whatsapp_number, contact.whatsapp_number), DIALLING_CODES[market] || "");
  const email = firstText(details.support_email, contact.email, details.email);

  const terms = storefrontContent?.terms || {};
  const policies = {
    privacy: stripPolicy(terms.privacy || details.master_privacy_policy),
    returns: stripPolicy(terms.returns || details.master_returns_terms),
    delivery: stripPolicy(terms.delivery || details.master_delivery_terms),
    cookies: stripPolicy(terms.cookies || details.master_cookie_policy),
    // RegEx has no place for terms and conditions; Kizazi has none until the owner writes them (then: src/shared/terms.mjs, as Veronica).
    terms: "",
  };

  const payment = storefrontContent?.payment || {};
  const paymentMethods = (Array.isArray(doc?.footer?.payment_methods) ? doc.footer.payment_methods : [])
    .map((method) => normalizeSpace(typeof method === "string" ? method : method?.label || method?.name))
    .filter(Boolean);

  return {
    name,
    legalName: normalizeSpace(details.legal_name),
    tagline: normalizeSpace(doc?.navigation?.logo_tagline),
    email,
    phone,
    whatsapp,
    address: firstText(details.address, contact.address, primary?.address),
    city: firstText(details.city, contact.city),
    country: firstText(details.country, contact.country),
    market,
    logoUrl: safeHttpUrl(details.branding?.logo_url || details.logo_url || ""),
    faviconUrl: safeHttpUrl(details.branding?.favicon_url || details.favicon_url || ""),
    socials: socialAccounts(details, contact),
    paymentMethods,
    policies,
    paybill: {
      number: normalizeSpace(payment.paybill_number),
      account: normalizeSpace(payment.paybill_account),
      till: normalizeSpace(payment.till_number),
    },
    branches: branches.map((store) => ({
      id: store.id,
      name: normalizeSpace(store.name),
      address: normalizeSpace(store.address),
      hours: normalizeSpace(store.hours),
      phone: normalizeSpace(store.phone),
      description: normalizeSpace(store.description),
      imageUrl: safeHttpUrl(store.image_url || store.photo_url || store.imageUrl || ""),
      latitude: store.latitude ?? null,
      longitude: store.longitude ?? null,
    })).filter((store) => store.name),
  };
}

/** Policy text is typed as plain text; keep its paragraphs, drop any markup. */
function stripPolicy(value) {
  const raw = String(value ?? "").replace(/\r\n/g, "\n").trim();
  if (!raw) return "";
  return raw
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.split("\n").map((line) => stripHtml(line)).filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}

/** Which of the shop's policy pages exist, i.e. have text. */
export function publishedPolicies(facts = {}) {
  return ["privacy", "returns", "delivery", "terms"].filter((key) => Boolean(facts?.policies?.[key]));
}

/**
 * The delivery choices the shop has said it offers, as words.
 * e.g. ["Standard Delivery", "Store Pickup"]
 *
 * Only a list the shop wrote. RegEx gives every shop "Standard Delivery" and
 * "Store Pickup" to begin with — including one with no branch to collect
 * from — and "store pickup available" in a page's description is a promise.
 */
export function shippingMethodLabels(checkoutConfig = null, storefrontContent = null) {
  if (!isCustomised(storefrontContent, "checkout.shipping_methods")) return [];
  const fromConfig = Array.isArray(checkoutConfig?.shipping_methods) ? checkoutConfig.shipping_methods : null;
  const fromContent = contentDocument(storefrontContent)?.checkout?.shipping_methods;
  const list = fromConfig || (Array.isArray(fromContent) ? fromContent : []);
  return list.map((method) => normalizeSpace(method?.label)).filter(Boolean);
}

/**
 * The ways of receiving an order that checkout offers.
 *
 * Checkout has to offer something, so RegEx's own list is used when the shop
 * has not written one — less "pickup" for a shop with nowhere to collect from.
 */
export function checkoutShippingMethods(checkoutConfig = null, storefrontContent = null, { branchCount = 0 } = {}) {
  const list = (Array.isArray(checkoutConfig?.shipping_methods) ? checkoutConfig.shipping_methods : []).filter((method) => method && method.key);
  if (isCustomised(storefrontContent, "checkout.shipping_methods") || branchCount > 0) return list;
  return list.filter((method) => String(method.key).toLowerCase() !== "pickup");
}

/**
 * Home-page service tiles the shop can actually stand behind.
 *
 * RegEx's default tiles include "Points for every order" while its own default
 * for the rewards programme is off, so a shop that has touched nothing promises
 * loyalty points it does not award. A tile about rewards is shown only when the
 * programme is switched on.
 */
export function serviceTiles(storefrontContent = null) {
  // RegEx's own four ("Easy returns", "Free collection", …) are not the shop's.
  if (!isCustomised(storefrontContent, "home.service_tiles")) return [];
  const doc = contentDocument(storefrontContent);
  const tiles = Array.isArray(doc?.home?.service_tiles) ? doc.home.service_tiles : [];
  const rewardsOn = Boolean(doc?.rewards?.enabled);
  return tiles
    .filter((tile) => tile && normalizeSpace(tile.title))
    .filter((tile) => rewardsOn || !(tile.icon === "rewards" || /\b(points|rewards?)\b/i.test(`${tile.title} ${tile.subtitle || ""}`)));
}

/**
 * The ways to pay this shop can be shown to accept.
 *
 * RegEx's default footer list is "Visa, Mastercard, M-Pesa, Airtel Money, Cash
 * on Delivery" for every shop, whatever it has set up. A list the shop edited
 * is the shop's word and is shown as written. A list it never touched is not:
 * then only what checkout really offers is named, and a shop that has
 * configured no way of paying yet shows nothing rather than five logos.
 */
export function acceptedPayments({ storefrontContent = null, checkoutConfig = null } = {}) {
  const doc = contentDocument(storefrontContent);
  const listed = (Array.isArray(doc?.footer?.payment_methods) ? doc.footer.payment_methods : [])
    .map((method) => normalizeSpace(typeof method === "string" ? method : method?.label || method?.name))
    .filter(Boolean);
  const customised = Array.isArray(storefrontContent?.customised) ? storefrontContent.customised : [];
  if (listed.length && customised.includes("footer.payment_methods")) return listed;

  const methods = Array.isArray(checkoutConfig?.checkout_methods) ? checkoutConfig.checkout_methods : [];
  const labels = [];
  for (const method of methods) {
    const key = String(method?.key || "").toLowerCase();
    if (["kpesa", "stk", "paybill", "both"].includes(key) && !labels.includes("M-Pesa")) labels.push("M-Pesa");
  }
  return labels;
}

/** Whether a dotted content path holds the shop's own words rather than a platform default. */
export function isCustomised(storefrontContent, path) {
  const customised = Array.isArray(storefrontContent?.customised) ? storefrontContent.customised : [];
  return customised.some((entry) => entry === path || String(entry).startsWith(`${path}.`));
}

/**
 * Whether the shop refuses orders for something it has none of.
 *
 * RegEx asks every shop this (Stock settings > "When an item is out of
 * stock"): let it be ordered anyway and filled when stock arrives, or refuse.
 * The storefront used to refuse always, whatever the shop had chosen. It
 * refuses only when the shop says so; a policy that has not been read yet is
 * not a refusal.
 */
export function refusesOutOfStock(checkoutConfig = null) {
  return String(checkoutConfig?.stock_policy?.out_of_stock_action || "").toLowerCase() === "block";
}

/**
 * The instalment plan the shop advertises on its products, or null.
 * Off unless the shop switched it on in Website Manager: "pay in 3,
 * interest-free" is a financial promise, and only the shop can make it.
 */
export function instalmentPlan(storefrontContent = null) {
  const doc = contentDocument(storefrontContent)?.product?.instalments;
  if (!doc?.enabled) return null;
  // Who the plan is with is the part only the shop can supply; a plan with
  // nobody named is not one a customer could take up.
  const provider = normalizeSpace(doc.provider);
  if (!provider) return null;
  // The number of payments is RegEx's 3 unless the shop changed it. Both are
  // the shop's setting once it has switched the plan on and named a provider.
  const count = Math.floor(Number(doc.count ?? 3));
  if (!(count >= 2)) return null;
  // "Interest-free" is said only where the shop said it: RegEx ticks that box
  // for everyone, so a tick alone is not the shop's word.
  return { count, interestFree: isCustomised(storefrontContent, "product.instalments.interest_free") && Boolean(doc.interest_free), provider };
}

/** Points earned per unit of currency, when the shop runs a rewards programme and has set a rate. */
export function rewardsRate(storefrontContent = null) {
  const rewards = contentDocument(storefrontContent)?.rewards;
  const rate = Number(rewards?.points_per_currency);
  if (!rewards?.enabled || !(rate > 0)) return null;
  return { rate, label: normalizeSpace(rewards.label) || "Rewards" };
}

/**
 * The messages for the bar above the header: the shop's top-bar line, and its
 * utility bar when it has switched one on and written what it says.
 * @returns {Array<{ text: string, link: string|null }>}
 */
export function promoMessages(storefrontContent = null) {
  const doc = contentDocument(storefrontContent);
  const messages = [];
  const top = normalizeSpace(doc?.hero_topbar?.message);
  if (top) messages.push({ text: top, link: null });
  const bar = doc?.navigation?.utility_bar;
  const barText = normalizeSpace(bar?.message);
  if (bar?.enabled && barText) messages.push({ text: barText, link: bar.link || null });
  return messages;
}

// RegEx's label for the offers link until a shop writes its own.
const DEFAULT_OFFER_LABEL = "-{discount}% Best Sellers";

/**
 * The offers link in the navigation, or null.
 *
 * RegEx's default is a link reading "-{discount}% Best Sellers", switched on,
 * and with no discount chosen it fills in 50: every shop that had touched
 * nothing advertised "-50% Best Sellers". A figure is printed only when it is
 * a real discount's — the shop chose one and it is running — and "Best
 * Sellers" only when the shop wrote those words. Otherwise the link is the
 * plain word, and it is there only while something is actually marked down.
 *
 * @returns {{ label: string, link: string }|null}
 */
export function offerNavigation(storefrontSettings = null, { hasDiscounts = false } = {}) {
  const nav = storefrontSettings?.featured_offer_nav;
  const chosen = Boolean(nav?.enabled && nav?.discount_rule_id && nav?.discount_rule && nav?.discount_active);
  if (chosen) {
    const template = normalizeSpace(nav.label);
    const label = template && template !== DEFAULT_OFFER_LABEL
      ? normalizeSpace(String(nav.resolved_label || template).replace(/\{discount\}/g, ""))
      : "";
    return { label: label || "Offers", link: normalizeSpace(nav.link) || "/offers" };
  }
  return hasDiscounts ? { label: "Offers", link: "/offers" } : null;
}

/** The pages that are not a shelf: the links the footer and the phone menu both carry. */
export function helpLinks({ shop = {}, blogCount = 0 } = {}) {
  return [
    { label: "About us", href: buildAboutLink() },
    { label: "Contact", href: buildContactLink() },
    { label: "Track an order", href: buildTrackOrderLink() },
    ...(blogCount ? [{ label: "Colour Journal", href: buildBlogLink() }] : []),
  ];
}
