/**
 * Reads from the shop's API, remembered.
 *
 * Everything this storefront shows is made of a handful of API answers — the
 * company, the categories, the content document, a page of products — and the
 * API takes its time over some of them: a hundred products is several seconds.
 * Asked for afresh by every visitor, that was several seconds of grey boxes on
 * every visit, and a crawler walking the sitemap was a load test of the API.
 *
 * So an answer is kept, and three rules decide how it is used:
 *
 *   fresh   For a minute or two an answer is simply reused.
 *   stale   After that it is still handed out at once, while a new copy is
 *           fetched behind it — nobody waits for the API twice. An answer that
 *           fails to refresh keeps being served for a while rather than turning
 *           a slow moment at the API into an empty shop.
 *   warm    Answers somebody asked for recently are refreshed before they go
 *           stale, so the next visitor finds them fresh.
 *
 * And one rule overrides all three: when RegEx says the shop changed something
 * (a webhook), everything is thrown away and read again.
 *
 * Only what is the same for everyone is ever kept: anonymous reads of the
 * public catalogue and the shop's own details. A request carrying a customer's
 * token is never served from here and never stored here.
 */

import { STOREFRONT_PATHS } from "../src/shared/routes.mjs";

const MAX_ENTRIES = 1500;
const MAX_BYTES = 96 * 1024 * 1024;
// A 404 is an answer and is remembered like one, a little less long so a
// product the shop has just added is served as soon as anyone asks twice.
const NOT_FOUND_SECONDS = 60;
// Nothing usable came back (timeout, 5xx). Remembered just long enough that an
// outage is not every visitor waiting out the full timeout one after another.
const NO_ANSWER_SECONDS = 15;
// How long an answer that could not be refreshed keeps being served.
const STALE_IF_ERROR_SECONDS = 30 * 60;
const KEPT_HEADERS = ["retry-after", "x-feed-items", "x-feed-skipped"];
// Keys asked for within this long are kept warm.
const WARM_WINDOW_MS = 20 * 60 * 1000;
const WARM_CONCURRENCY = 2;
// A holiday campaign starts and ends at midnight, and RegEx sends no webhook
// when it does: its answer is never handed out older than this — fresh,
// stale while a new copy is fetched, or kept through an outage.
const HOLIDAY_PATH = "/public/storefront/holiday";
const HOLIDAY_MAX_AGE_SECONDS = 5 * 60;

/**
 * Anonymous GETs of these paths answer the same for every visitor.
 *
 * Deliberately a list of what may be kept, not of what may not: an endpoint
 * RegEx adds tomorrow is passed straight through until somebody decides it is
 * safe. Orders, accounts, anything under /customers and live stock levels are
 * not here and never will be.
 */
const SHAREABLE = [
  /^\/public\/products$/,
  /^\/public\/products\/facets$/,
  /^\/public\/products\/by-slug\/[^/]+$/,
  /^\/public\/products\/\d+$/,
  /^\/public\/products\/\d+\/reviews$/,
  /^\/public\/categories$/,
  /^\/public\/categories\/by-slug\/[^/]+$/,
  /^\/public\/categories\/\d+\/images$/,
  /^\/public\/prices$/,
  /^\/public\/price-categories$/,
  /^\/public\/images$/,
  /^\/public\/carousel$/,
  /^\/public\/stores$/,
  /^\/public\/company$/,
  /^\/public\/blogs$/,
  /^\/public\/blogs\/by-slug\/[^/]+$/,
  /^\/public\/blogs\/\d+$/,
  /^\/public\/blogs\/\d+\/comments$/,
  /^\/public\/partners(\/\d+)?$/,
  /^\/public\/portfolios(\/\d+|\/by-slug\/[^/]+)?$/,
  /^\/public\/promotions$/,
  /^\/public\/checkout\/config$/,
  /^\/public\/storefront\/(settings|ads|content|theme)$/,
  /^\/public\/storefront\/holiday$/,
  /^\/public\/tenant-branding$/,
  /^\/public\/bot\/status$/,
  /^\/public\/customers\/security-config$/,
  /^\/public\/seo\/(site|overrides)$/,
];

/**
 * The parameters a kept answer may be asked for with, and what each may hold.
 *
 * Every distinct spelling of a request is one more answer to fetch and keep,
 * and the spelling is the visitor's to choose. So only parameters this
 * storefront itself sends are shared, and only with values from a small set:
 * a number, a short word, this site's own list of addresses. Anything else —
 * a search for arbitrary text, a parameter nobody here knows — is passed
 * straight to the API for that one visitor and not kept.
 */
const NUMBER = /^\d{1,7}$/;
const WORD = /^[a-z][a-z0-9_-]{0,23}$/i;
const SHAREABLE_PARAMS = {
  page: NUMBER,
  per_page: NUMBER,
  category_id: NUMBER,
  subcategory_id: NUMBER,
  product_id: NUMBER,
  blog_id: NUMBER,
  sort: WORD,
  direction: WORD,
  price_type: WORD,
  featured: WORD,
  exact: WORD,
  requires_prescription: WORD,
  paths: { test: (value) => value === STOREFRONT_PATHS },
};

function splitPath(pathWithQuery = "") {
  const text = String(pathWithQuery);
  const at = text.indexOf("?");
  return at === -1 ? [text, ""] : [text.slice(0, at), text.slice(at + 1)];
}

/** The oldest an answer for this path may be when it is handed out, in milliseconds. */
function maxAgeMs(pathWithQuery = "") {
  return splitPath(pathWithQuery)[0] === HOLIDAY_PATH ? HOLIDAY_MAX_AGE_SECONDS * 1000 : Infinity;
}

export function isShareable(pathWithQuery = "") {
  const [pathname, query] = splitPath(pathWithQuery);
  if (!SHAREABLE.some((pattern) => pattern.test(pathname))) return false;
  const seen = new Set();
  for (const [name, value] of new URLSearchParams(query)) {
    const allowed = SHAREABLE_PARAMS[name];
    if (!Object.hasOwn(SHAREABLE_PARAMS, name) || seen.has(name) || !allowed.test(value)) return false;
    seen.add(name);
  }
  return true;
}

/**
 * The same request spelled the same way: parameters in one order. The page
 * the server writes and the app that takes it over ask for the same products,
 * and must find the same kept answer whichever of them asked first.
 *
 * This is also the address the API is asked at. The two used to differ — the
 * key was made from the text up to a second "?", the request from all of it —
 * so one visitor could ask for nothing in particular and have the empty answer
 * kept as the shop's first page of products for everyone.
 */
export function canonicalPath(pathWithQuery = "") {
  const [pathname, query] = splitPath(pathWithQuery);
  if (!query) return pathname;
  const params = new URLSearchParams(query);
  params.sort();
  const sorted = params.toString();
  return sorted ? `${pathname}?${sorted}` : pathname;
}

export function createUpstream({
  apiBase,
  apiKey = "",
  tenant = "",
  timeoutMs = 15000,
  cacheSeconds = 120,
  staleSeconds = 600,
  fetchImpl = fetch,
  now = () => Date.now(),
  keepWarm = true,
} = {}) {
  // A setting that is not a number would make every comparison below false:
  // answers that never expire, or a timer that fires without pause.
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) timeoutMs = 15000;
  if (!Number.isFinite(cacheSeconds) || cacheSeconds <= 0) cacheSeconds = 120;
  if (!Number.isFinite(staleSeconds) || staleSeconds < 0) staleSeconds = 600;

  const cache = new Map();
  const inFlight = new Map();
  let generation = 0;
  let bytes = 0;
  let warmTimer = null;
  let warming = 0;

  function headersFor({ origin = "", accept = "application/json" } = {}) {
    const headers = { Accept: accept };
    if (apiKey) headers["X-API-Key"] = apiKey;
    if (tenant) headers["X-Tenant"] = tenant;
    // RegEx builds absolute URLs (canonical, sitemap <loc>, og:url) from the
    // storefront's own origin when the company record names no website, and it
    // learns that origin from these two headers.
    if (origin) {
      try {
        const url = new URL(origin);
        headers["X-Forwarded-Host"] = url.host;
        headers["X-Forwarded-Proto"] = url.protocol.replace(":", "");
      } catch {
        // Not an origin; RegEx falls back to what it has on record.
      }
    }
    return headers;
  }

  /** One uncached request. Used for the crawler files, which have their own caching upstream. */
  function request(path, { origin = "", accept = "application/json", timeout = timeoutMs } = {}) {
    return fetchImpl(`${apiBase}${path}`, {
      headers: headersFor({ origin, accept }),
      redirect: "manual",
      signal: AbortSignal.timeout(timeout),
    });
  }

  async function fetchOnce(path, origin, { accept, timeout } = {}) {
    try {
      const response = await request(path, { origin, accept, timeout: timeout || Math.min(timeoutMs, 12000) });
      const body = Buffer.from(await response.arrayBuffer());
      const status = response.status === 404 ? 404 : response.ok ? 200 : 0;
      // What the API says alongside the body and a caller may need: how long a
      // refusal lasts, and what the merchant feed left out.
      const headers = {};
      for (const name of KEPT_HEADERS) {
        const value = response.headers.get(name);
        if (value) headers[name] = value;
      }
      return {
        status,
        upstreamStatus: response.status,
        contentType: response.headers.get("content-type") || "application/json",
        body,
        headers,
      };
    } catch (error) {
      return { status: 0, upstreamStatus: 0, contentType: "application/json", body: Buffer.alloc(0), error: error?.name === "TimeoutError" ? "timeout" : String(error?.message || error) };
    }
  }

  function store(key, value) {
    const previous = cache.get(key);
    if (previous) bytes -= previous.value.body.length;
    cache.delete(key);
    cache.set(key, {
      value,
      at: now(),
      touched: previous?.touched || now(),
      asked: previous?.asked || 0,
      path: previous?.path,
      origin: previous?.origin,
      options: previous?.options,
    });
    bytes += value.body.length;
    while (cache.size > MAX_ENTRIES || bytes > MAX_BYTES) {
      const leaving = nextToLeave(key);
      if (leaving === undefined) break;
      bytes -= cache.get(leaving).value.body.length;
      cache.delete(leaving);
    }
  }

  /**
   * Which answer makes room for a new one.
   *
   * Something asked for once goes before something asked for again, and among
   * equals the one put in longest ago: a run of requests each spelled a little
   * differently pushes out its own answers, not the home page's.
   */
  function nextToLeave(keep) {
    let oldest;
    for (const [candidate, entry] of cache) {
      if (candidate === keep) continue;
      if (entry.asked < 2) return candidate;
      oldest ??= candidate;
    }
    return oldest;
  }

  function refresh(key, path, origin, options) {
    if (inFlight.has(key)) return inFlight.get(key);
    const startedIn = generation;
    const pending = fetchOnce(path, origin, options)
      .then((value) => {
        const previous = cache.get(key);
        // An answer that set out before the shop changed something describes
        // the shop as it was. It is handed to whoever was waiting, not kept.
        if (startedIn !== generation) return value;
        if (value.status === 0 && previous?.value.status === 200 && now() - previous.at < Math.min(STALE_IF_ERROR_SECONDS * 1000, maxAgeMs(path))) {
          // Could not refresh: what there is stays, and is not retried at once.
          previous.retryAfter = now() + NO_ANSWER_SECONDS * 1000;
          return previous.value;
        }
        store(key, value);
        const entry = cache.get(key);
        if (entry) {
          entry.path = path;
          entry.origin = origin;
          entry.options = options;
        }
        return value;
      })
      .finally(() => {
        // Only if it is still this request that is waited on: after an
        // invalidation a newer one may have taken the place.
        if (inFlight.get(key) === pending) inFlight.delete(key);
      });
    inFlight.set(key, pending);
    return pending;
  }

  function lifetimeMs(value, path = "") {
    const fresh = Math.min(cacheSeconds * 1000, maxAgeMs(path));
    if (value.status === 200) return fresh;
    if (value.status === 404) return Math.min(fresh, NOT_FOUND_SECONDS * 1000);
    return NO_ANSWER_SECONDS * 1000;
  }

  /**
   * The raw answer for a path: `{ status, contentType, body }`.
   *
   * `status` is 200, 404, or 0 — and 0 means nothing usable came back, which
   * callers treat as "do not know", never as "does not exist".
   */
  async function getRaw(requested, { origin = "", accept, timeout } = {}) {
    // One spelling for the key and for the request, so what is kept under a
    // key is always the answer to exactly that key.
    const path = canonicalPath(requested);
    const key = `${origin}|${path}`;
    const options = accept || timeout ? { accept, timeout } : undefined;
    const entry = cache.get(key);
    if (entry) {
      entry.touched = now();
      entry.asked += 1;
      const age = now() - entry.at;
      const fresh = lifetimeMs(entry.value, path);
      if (age < fresh) return entry.value;
      // Only a good answer is worth serving stale.
      if (entry.value.status === 200 && age < Math.min(fresh + staleSeconds * 1000, maxAgeMs(path))) {
        if (!(entry.retryAfter > now())) refresh(key, path, origin, options).catch(() => {});
        return entry.value;
      }
    }
    const value = await refresh(key, path, origin, options);
    const stored = cache.get(key);
    if (stored) {
      stored.touched = now();
      stored.asked += 1;
    }
    startWarming();
    return value;
  }

  /** The same, parsed: `{ status, data }`. */
  async function getJson(path, options = {}) {
    const value = await getRaw(path, options);
    if (value.status !== 200) return { status: value.status, data: null, upstreamStatus: value.upstreamStatus, error: value.error };
    if (value.parsed === undefined) {
      try {
        value.parsed = JSON.parse(value.body.toString("utf8"));
      } catch {
        value.parsed = null;
      }
    }
    return value.parsed === null ? { status: 0, data: null } : { status: 200, data: value.parsed };
  }

  /** The data of a 200, or `fallback` for anything else. */
  async function read(path, options = {}, fallback = null) {
    const answer = await getJson(path, options);
    return answer.status === 200 ? answer.data : fallback;
  }

  /** The shop changed something: nothing kept is trusted any more. */
  function invalidate() {
    generation += 1;
    cache.clear();
    bytes = 0;
    // A request already on its way set out before the change. Whoever is
    // waiting for it gets its answer; whoever asks from now on starts afresh
    // rather than being handed the shop as it was.
    inFlight.clear();
  }

  /**
   * Refresh what was asked for recently before it goes stale, a couple at a
   * time. Stops by itself once nobody has asked for anything in a while, so an
   * idle shop puts no load on the API at all.
   */
  function warmTick() {
    const current = now();
    let active = false;
    for (const [key, entry] of cache) {
      if (current - entry.touched > WARM_WINDOW_MS) continue;
      active = true;
      if (warming >= WARM_CONCURRENCY) break;
      if (entry.value.status !== 200 || !entry.path || inFlight.has(key)) continue;
      // Asked for once is not a habit; keeping it warm would let anyone set
      // this server to fetching whatever they named, for as long as the window.
      if (entry.asked < 2) continue;
      if (entry.retryAfter > current) continue;
      if (current - entry.at < lifetimeMs(entry.value, entry.path) * 0.75) continue;
      warming += 1;
      refresh(key, entry.path, entry.origin || "", entry.options)
        .catch(() => {})
        .finally(() => {
          warming -= 1;
        });
    }
    if (!active) stopWarming();
  }

  function startWarming() {
    if (!keepWarm || warmTimer) return;
    warmTimer = setInterval(warmTick, Math.max(5000, cacheSeconds * 1000 * 0.1));
    warmTimer.unref?.();
  }

  function stopWarming() {
    if (warmTimer) clearInterval(warmTimer);
    warmTimer = null;
  }

  return { getRaw, getJson, read, request, headersFor, invalidate, stop: stopWarming, size: () => cache.size, bytes: () => bytes };
}
