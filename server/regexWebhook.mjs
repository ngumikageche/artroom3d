import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The events RegEx sends (app/services/webhooks.py), and what each means to a
 * storefront.
 *
 *   order      an order changed — a page showing one should re-read it
 *   catalogue  products, categories, stock or reviews changed
 *   storefront Website Manager content, settings, theme, adverts, delivery
 *              rules or saved page titles changed; `data.section` says which
 *   carousel   the home page slides changed
 *   stores     a branch changed
 *   test       the dashboard's Test button
 *   ignored    real, but nothing a storefront draws (API keys)
 */
const EVENT_KINDS = {
  "dashboard.webhook.test": "test",
  "public.order.created": "order",
  "public.order.paid": "order",
  "public.order.updated": "order",
  "dashboard.category.created": "catalogue",
  "dashboard.category.updated": "catalogue",
  "dashboard.category.deleted": "catalogue",
  "dashboard.product.created": "catalogue",
  "dashboard.product.updated": "catalogue",
  "dashboard.product.deleted": "catalogue",
  "dashboard.stock.created": "catalogue",
  "dashboard.stock.updated": "catalogue",
  "dashboard.stock.deleted": "catalogue",
  "dashboard.review.approved": "catalogue",
  "dashboard.review.rejected": "catalogue",
  "dashboard.review.deleted": "catalogue",
  "dashboard.storefront.updated": "storefront",
  "dashboard.carousel.updated": "carousel",
  "dashboard.store.updated": "stores",
  "dashboard.public_api_key.created": "ignored",
  "dashboard.public_api_key.updated": "ignored",
  "dashboard.public_api_key.deleted": "ignored",
};

export const supportedRegexEvents = new Set(Object.keys(EVENT_KINDS));

const EVENT_NAME = /^(public|dashboard)\.[a-z_]+(\.[a-z_]+)+$/;
const STOREFRONT_SECTIONS = new Set(["content", "settings", "theme", "ads", "delivery", "seo"]);

/**
 * What kind of change an event is, or "" for something that is not an event
 * name at all.
 *
 * An event this file has not heard of, but which is shaped like one of RegEx's,
 * is accepted as "unknown" rather than refused: RegEx adds events, and a
 * receiver that answers 400 to a new one fills the shop's delivery log with
 * failures for something that is not its fault. An unknown event still means
 * "something changed", so it is treated as the widest kind of change.
 */
export function eventKind(event = "") {
  const name = String(event || "");
  // hasOwn, not a plain lookup: "constructor" is a property of every object.
  if (Object.hasOwn(EVENT_KINDS, name)) return EVENT_KINDS[name];
  return EVENT_NAME.test(name) ? "unknown" : "";
}

export function verifyRegexSignature({ secret, timestamp, rawBody, signature }) {
  if (!secret || !timestamp || !signature || !Buffer.isBuffer(rawBody)) {
    return false;
  }

  const expected = `sha256=${createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest("hex")}`;
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(String(signature));

  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
}

export function isFreshTimestamp(timestamp, now = Date.now(), toleranceSeconds = 300) {
  const value = Number(timestamp);
  return Number.isFinite(value) && value > 0 && Math.abs(Math.floor(now / 1000) - value) <= toleranceSeconds;
}

export function readWebhookEvent(payload = {}, headerEvent = "") {
  return headerEvent || payload?.type || payload?.event || "";
}

export function readOrderReference(payload = {}) {
  const data = payload?.data || {};
  return data.tracking_number || data.order_id || data.id || null;
}

/**
 * What an open page is told about a delivery: the event's name, its kind, and
 * for a storefront change which section — never the payload, which for an
 * order carries a customer's name, phone and basket.
 */
export function browserMessage(event, payload = {}) {
  const kind = eventKind(event);
  const message = { event: String(event), kind };
  if (kind === "storefront") {
    const section = String(payload?.data?.section || "");
    if (STOREFRONT_SECTIONS.has(section)) message.section = section;
  }
  return message;
}

/** Whether the pages this server has built are out of date after an event. */
export function eventChangesPages(event) {
  return ["catalogue", "storefront", "carousel", "stores", "unknown"].includes(eventKind(event));
}
