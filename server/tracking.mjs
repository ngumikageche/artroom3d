/**
 * RegEx's analytics snippet, filled in for this shop.
 *
 * The snippet itself is RegEx's (tracking-snippet.js.txt, copied verbatim). It
 * is written into every page as an inert block — `type="text/plain"` — so that
 * nothing is stored or sent until the visitor allows statistics in the cookie
 * banner; src/lib/analytics.js starts it then.
 *
 * The values it needs are all public: the tracking id is the company's euid
 * (already in every /public/company answer), and the tenant key and endpoint
 * are what RegEx's own copy of the snippet prints into any site it is pasted
 * on.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const FUNNEL_STAGES = ["awareness", "engaged", "product_intent", "checkout_intent", "converted"];
export const CONVERSION_EVENTS = [
  "purchase",
  "lead_submitted",
  "form_submitted",
  "contact_submitted",
  "demo_booked",
  "signup_completed",
  "subscription_started",
];

let templateCache = null;

function template() {
  if (templateCache === null) {
    const raw = readFileSync(path.join(here, "tracking-snippet.js.txt"), "utf8");
    // The file opens with a comment for whoever maintains it; pages do not need it.
    templateCache = raw.replace(/^(\/\/[^\n]*\n)+/, "");
  }
  return templateCache;
}

/** A JSON literal that cannot close the script element it is written into. */
function literal(value) {
  return JSON.stringify(value).replace(/<\//g, "<\\/").replace(/<!--/g, "<\\!--");
}

export function snippetVersion() {
  const match = /^\/\/ RegEx Analytics tracking snippet, version (\d+)\./.exec(readFileSync(path.join(here, "tracking-snippet.js.txt"), "utf8"));
  return match ? Number(match[1]) : 0;
}

/**
 * The snippet's JavaScript for one shop, or "" when there is not enough to
 * report with (no tracking id means the company record could not be read).
 */
export function buildTrackingScript({ trackingId = "", tenant = "", apiBase = "", siteHosts = [] } = {}) {
  if (!trackingId || !apiBase) return "";
  const hosts = [...new Set(siteHosts.map((host) => String(host || "").toLowerCase().replace(/^www\./, "")).filter(Boolean))].sort();
  return template()
    .replace("__TRACKING_ID__", () => literal(String(trackingId)))
    .replace("__TENANT_KEY__", () => literal(String(tenant || "")))
    .replace("__API_ENDPOINT__", () => literal(`${String(apiBase).replace(/\/+$/, "")}/api/track`))
    .replace("__VERSION__", () => literal(snippetVersion()))
    .replace("__SITE_HOSTS__", () => literal(hosts))
    .replace("__FUNNEL_STAGES__", () => literal(FUNNEL_STAGES))
    .replace("__CONVERSION_EVENTS__", () => literal(CONVERSION_EVENTS));
}

/** The inert element the page carries. `data-consent` names the purpose that unlocks it. */
export function trackingElement(options) {
  const script = buildTrackingScript(options);
  if (!script) return "";
  return `<script type="text/plain" id="rx-analytics" data-consent="statistics">\n${script}</script>`;
}
