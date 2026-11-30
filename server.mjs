/**
 * The storefront's server: Tenara Pharmacy and Anaya Pharmaceuticals, one
 * shop on two web addresses.
 *
 * One small Node process, no dependencies at run time, that does six jobs:
 *
 *   0. Decides which pharmacy a request is for, from the address it arrived
 *      on and nothing else (server/hosts.mjs). An address that is not one of
 *      the shop's is redirected, never served.
 *   1. Writes every page before sending it: the app rendered with the shop's
 *      data, and the title, description, canonical address and structured
 *      data in the words of the address's own pharmacy, so a search engine,
 *      a link preview and a slow phone all get a real page. (server/pages.mjs)
 *   2. Holds the API key. The browser calls /api here; this adds the shop's
 *      key and tenant and forwards the call to RegEx.
 *   3. Serves the files a crawler looks for at the root of a site — robots.txt,
 *      sitemap.xml, the merchant feed, the blog's RSS — fetched from RegEx with
 *      this site's own addresses in them.
 *   4. Receives RegEx's signed webhooks and tells open pages that something
 *      changed, so a corrected price or a landed payment shows without a reload.
 *   5. Serves the built files properly: compressed, cached by kind, and with a
 *      404 for a file that is not there.
 */
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { composeDocument, hasMarkers } from "./server/document.mjs";
import { loadEnvFile, readConfig } from "./server/env.mjs";
import { parseSites, requestHost as hostOf, resolveSite, originsByBrand } from "./server/hosts.mjs";
import {
  ACCESS_COOKIE,
  ISSUING,
  LOGOUT,
  REFRESH_COOKIE,
  REFRESH_PATH,
  clearedCookies,
  fromOwnPage,
  parseCookies,
  sessionCookies,
  tokensIn,
  withoutTokens,
} from "./server/customerSession.mjs";
import { createPages } from "./server/pages.mjs";
import {
  browserMessage,
  eventChangesPages,
  eventKind,
  isFreshTimestamp,
  readOrderReference,
  readWebhookEvent,
  verifyRegexSignature,
} from "./server/regexWebhook.mjs";
import { mergeSitemap } from "./server/sitemap.mjs";
import { findFile, looksLikeAsset, send, sendFile } from "./server/static.mjs";
import { trackingElement } from "./server/tracking.mjs";
import { createUpstream, isShareable } from "./server/upstream.mjs";
import { BRANDS, DEFAULT_BRAND } from "./src/shared/brands.mjs";
import { shopFrom } from "./src/shared/loaders.mjs";
import { POLICY_PAGES, STOREFRONT_PATHS, buildCategoryLink } from "./src/shared/routes.mjs";
import { publishedPolicies } from "./src/shared/shop.mjs";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// In the container the environment arrives from docker; on a laptop these two
// files are read instead. Neither overrides a value the process was given.
// (STOREFRONT_NO_ENV_FILES is for the tests, which must not pick up a real key.)
if (!process.env.STOREFRONT_NO_ENV_FILES) {
  loadEnvFile(path.join(rootDir, ".env.local"));
  loadEnvFile(path.join(rootDir, ".env"));
}

// Where the built site is: dist/client holds the browser's files and the page
// template, dist/server the app the pages are rendered with. Always ./dist,
// except in the tests.
const distRoot = process.env.STOREFRONT_DIST ? path.resolve(process.env.STOREFRONT_DIST) : path.join(rootDir, "dist");
const distDir = path.join(distRoot, "client");
// `npm run dev`: the same server, with Vite serving the app's source and
// rendering pages from it as it changes. Never in a container.
const devMode = process.argv.includes("--dev");

const config = readConfig();
// The shop's addresses and the pharmacy each wears. A bad value stops the
// server at start, rather than serving the wrong brand on an address.
const sites = parseSites(process.env.SITES || "");
const sitesByBrand = originsByBrand(sites);
const upstream = createUpstream({ ...config, timeoutMs: config.apiTimeoutMs });

let vite = null;
let renderModule = null;
/** The app's render function: Vite's live copy in --dev, else the built one. */
async function getRender() {
  if (vite) return (await vite.ssrLoadModule("/src/entry-server.jsx")).render;
  renderModule ||= import(pathToFileURL(path.join(distRoot, "server", "entry-server.js")).href).catch((error) => {
    renderModule = null;
    throw error;
  });
  return (await renderModule).render;
}
const pages = createPages({ upstream, getRender, features: { googleSignIn: config.googleSignIn } });

// What a call through /api may carry. One call carries a file — a photograph
// of a prescription, base64-encoded — and gets room for it; everything else is
// a form, and a form is small. The body is held in memory until it is sent on,
// so the large allowance is also limited to a few at a time: without that, a
// few dozen uploads started together were the whole machine's memory.
const MAX_UPLOAD_BODY = 12 * 1024 * 1024;
const MAX_FORM_BODY = 256 * 1024;
const MAX_UPLOADS_AT_ONCE = 6;
// Kizazi takes no uploads (Veronica took prescriptions here); the larger body limit is kept for one.
const UPLOAD_ROUTES = new Set();
const MAX_WEBHOOK_BODY = 1024 * 1024;
const PATHS = encodeURIComponent(STOREFRONT_PATHS);

const SECURITY_HEADERS = {
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  // Checkout may ask where to deliver to; nothing here uses a camera or a microphone.
  "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
};

function log(level, message, extra = {}) {
  const line = JSON.stringify({ level, message, ...extra });
  if (level === "error") console.error(line);
  else console.info(line);
}

function sendJson(request, response, status, payload, headers = {}) {
  return send(request, response, {
    status,
    body: JSON.stringify(payload),
    contentType: "application/json; charset=utf-8",
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

function sendRedirect(request, response, location, status = 301) {
  return send(request, response, {
    status,
    body: `Moved to ${location}\n`,
    contentType: "text/plain; charset=utf-8",
    // A browser may remember a permanent redirect, but not for long: the list
    // of them is part of this application, and a change has to be able to land.
    headers: { Location: location, "Cache-Control": status === 301 ? "public, max-age=3600" : "no-store" },
  });
}

/* ------------------------------------------------------------------ */
/* Who is asking, and on which address                                 */
/* ------------------------------------------------------------------ */

function isLocalAddress(address = "") {
  const value = String(address).replace(/^::ffff:/, "");
  return value === "127.0.0.1" || value === "::1" || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(value);
}

/**
 * The visitor's address, for RegEx's per-visitor limits.
 *
 * RegEx limits sign-ups, checkouts and the like per address. Calls arriving
 * through this server all come from this server, so unless the visitor's own
 * address is passed on, one shopper's five attempts are every shopper's five.
 * Behind nginx the address is the last entry nginx appended to
 * X-Forwarded-For; anything a client wrote into that header itself comes
 * before it and is ignored, so the header cannot be used to pose as another
 * visitor.
 */
function clientAddress(request) {
  const socketAddress = request.socket?.remoteAddress || "";
  if (isLocalAddress(socketAddress)) {
    const forwarded = String(request.headers["x-forwarded-for"] || "").split(",").map((part) => part.trim()).filter(Boolean);
    const last = forwarded[forwarded.length - 1];
    if (last && /^[0-9a-f:.]+$/i.test(last)) return last;
    const real = String(request.headers["x-real-ip"] || "").trim();
    if (real && /^[0-9a-f:.]+$/i.test(real)) return real;
  }
  return socketAddress.replace(/^::ffff:/, "");
}

/**
 * The host name the request was made to.
 *
 * Read from Host and nothing else. nginx passes the visitor's Host through,
 * and X-Forwarded-Host is not something it sets — so that header, when
 * present, was written by the visitor, and believing it would let anyone
 * choose which pharmacy's page is written, and the address its canonical
 * links point to.
 */
function requestHost(request) {
  const host = hostOf(request.headers);
  return /^[a-z0-9.-]+(:\d+)?$/.test(host) ? host : "";
}

// Without SITES (a laptop) every host is served, and everything read from the
// API is kept per address. The Host header is the caller's to write, so the
// number of addresses believed is capped: without that, a stream of requests
// each naming a new host would each fetch the whole catalogue afresh. Past
// the cap a new name is refused. A deployment sets SITES and none of this
// applies.
const seenOrigins = [];
const MAX_SEEN_ORIGINS = 6;
let lastRefusalLogged = 0;

/**
 * Which pharmacy, on which address, a request is for:
 * `{ kind: "serve", brand, origin }`, `{ kind: "redirect", location }`, or
 * `{ kind: "refuse" }` (only without SITES, past the cap above).
 */
/**
 * Whether the visitor reached nginx over https: nginx sets X-Forwarded-Proto
 * from the connection, over anything a client sent. (Reached directly, the
 * header is the client's, and the worst it can do is ask for a header a
 * browser ignores over plain http.)
 */
function servedOverHttps(request) {
  return String(request.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase() === "https";
}

function siteFor(request, url) {
  const host = requestHost(request);
  const protocol = servedOverHttps(request) ? "https" : "http";
  const answer = resolveSite({
    sites,
    host,
    protocol,
    pathWithQuery: `${url.pathname}${url.search}`,
    previewBrand: url.searchParams.get("brand") || "",
  });
  if (sites.length || answer.kind !== "serve" || !answer.origin) return answer;
  if (seenOrigins.includes(answer.origin)) return answer;
  if (seenOrigins.length >= MAX_SEEN_ORIGINS) return { kind: "refuse" };
  seenOrigins.push(answer.origin);
  return answer;
}

function refuseUnknownHost(request, response) {
  if (Date.now() - lastRefusalLogged > 60000) {
    lastRefusalLogged = Date.now();
    log("error", "A request for a host name this server has not been told about was refused. Set SITES to the shop's addresses.", {
      host: requestHost(request),
      serving: seenOrigins,
    });
  }
  return sendJson(request, response, 421, { error: "This address is not served here." });
}

/** Every address the shop is served on, for the analytics snippet's list of its own hosts. */
function siteHosts() {
  return sites.length ? sites.map((site) => site.host.replace(/:\d+$/, "")) : seenOrigins.map((origin) => new URL(origin).hostname);
}

// Past this, nothing more is read at all: the connection is closed. It is
// above anything nginx lets through (client_max_body_size 12m).
const HARD_BODY_LIMIT = 16 * 1024 * 1024;

/**
 * The request's body, or a 413 when it is larger than `limit`.
 *
 * A body that is too large is still read to its end, and thrown away as it
 * arrives: an answer sent while the caller is still sending is one many
 * callers never read, and a connection left with half a body on it is no use
 * to the next request. Only past the hard limit is the connection cut instead.
 */
function readBody(request, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const tooLarge = (close) => {
      const error = new Error("Request body too large");
      error.status = 413;
      error.closeConnection = close;
      return error;
    };
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      request.off("data", onData);
      request.off("end", onEnd);
      request.off("error", onError);
      request.off("aborted", onAborted);
      if (error) reject(error);
      else resolve(value);
    };
    function onData(chunk) {
      size += chunk.length;
      if (size > HARD_BODY_LIMIT) {
        finish(tooLarge(true));
        return;
      }
      if (size <= limit) chunks.push(chunk);
      else chunks.length = 0;
    }
    function onEnd() {
      if (size > limit) finish(tooLarge(false));
      else finish(null, Buffer.concat(chunks));
    }
    function onError(error) {
      finish(error);
    }
    function onAborted() {
      const error = new Error("The request was abandoned before it was complete");
      error.status = 400;
      finish(error);
    }
    request.on("data", onData);
    request.on("end", onEnd);
    request.on("error", onError);
    request.on("aborted", onAborted);
  });
}

/* ------------------------------------------------------------------ */
/* /api — the browser's calls to RegEx, with the key added here        */
/* ------------------------------------------------------------------ */

/**
 * A path that is only what it looks like: no encoded slash or backslash, no
 * "." or ".." segment once decoded. `/public/..%2Fauth%2Flogin` begins with
 * /public and is not a public route; whether it would have reached another one
 * depends on what stands in front of the API, which is not for this server to
 * find out by sending it there with the shop's key attached.
 */
function isPlainPath(pathname) {
  if (/%(2f|5c)/i.test(pathname)) return false;
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  return !decoded.split("/").some((segment) => segment === "." || segment === "..");
}

let uploadsInFlight = 0;

async function proxyToApi(request, response, url, site) {
  // Only the public API is reachable through here. The dashboard's own routes
  // sit on the same host, and this proxy is not a way in to them.
  const upstreamPath = url.pathname.slice("/api".length) || "/";
  if (!/^\/public(\/|$)/.test(upstreamPath) || !isPlainPath(upstreamPath)) {
    return sendJson(request, response, 404, { error: "Not found" });
  }

  const origin = site.origin;
  const headers = upstream.headersFor({ origin, accept: request.headers.accept || "application/json" });
  if (request.headers.authorization) headers.Authorization = request.headers.authorization;
  if (request.headers["content-type"]) headers["Content-Type"] = request.headers["content-type"];
  if (request.headers["user-agent"]) headers["User-Agent"] = request.headers["user-agent"];
  if (request.headers["accept-language"]) headers["Accept-Language"] = request.headers["accept-language"];
  const address = clientAddress(request);
  if (address) headers["X-Forwarded-For"] = address;

  const method = request.method || "GET";
  const route = `${method} ${upstreamPath.replace(/\/+$/, "")}`;
  const changes = !["GET", "HEAD"].includes(method);

  // A customer's sign-in (server/customerSession.mjs): kept in cookies only
  // this server reads, and written into the call as RegEx expects it.
  const cookies = parseCookies(request.headers.cookie);
  const session = { access: cookies[ACCESS_COOKIE] || "", refresh: cookies[REFRESH_COOKIE] || "", set: [] };
  const secure = servedOverHttps(request) || /^https:/i.test(origin || "");
  const carriesSession = Boolean(session.access || session.refresh);
  if (changes && (carriesSession || upstreamPath.startsWith("/public/customers/")) && !fromOwnPage(request.headers, origin, hostOf(request.headers))) {
    return sendJson(request, response, 403, { error: "Please try again from the pharmacy's own page." });
  }
  if (route === LOGOUT || route === `POST ${REFRESH_PATH}`) {
    if (session.refresh) headers.Authorization = `Bearer ${session.refresh}`;
  } else if (!headers.Authorization && carriesSession) {
    if (!session.access && session.refresh) await renewSession(session, headers, secure);
    if (session.access) headers.Authorization = `Bearer ${session.access}`;
  }

  // A read of the catalogue by a visitor who is not signed in is the same for
  // everyone, so it is answered from what this server already holds — which
  // is what turns the first page of products from a wait of seconds into none.
  // A signed-in customer's calls carry their token and always go to the API:
  // their prices may be their own.
  if (method === "GET" && !headers.Authorization && isShareable(upstreamPath)) {
    const kept = await upstream.getRaw(`${upstreamPath}${url.search}`, { origin });
    // The API answered, and its answer was a refusal — a wrong key, too many
    // requests. That is passed on as what it is. Reported as "unavailable", a
    // mistyped key looked exactly like an outage, to the visitor and to
    // `deploy.sh verify` alike.
    const refused = kept.status === 0 && kept.upstreamStatus >= 400 && kept.upstreamStatus < 500;
    if (kept.status === 0 && !refused) {
      return sendJson(request, response, 502, { error: "The pharmacy's service is temporarily unavailable." }, cookieHeaders(session));
    }
    // The browser itself keeps nothing: how fresh this is, is decided here.
    const answerHeaders = { "Cache-Control": "no-store", ...cookieHeaders(session) };
    if (refused && kept.headers?.["retry-after"]) answerHeaders["Retry-After"] = kept.headers["retry-after"];
    return send(request, response, {
      status: kept.upstreamStatus || kept.status,
      body: kept.body,
      contentType: kept.contentType,
      headers: answerHeaders,
    });
  }

  const upload = changes && UPLOAD_ROUTES.has(route);
  if (upload && uploadsInFlight >= MAX_UPLOADS_AT_ONCE) {
    // Answered without reading the file, so the connection it is arriving on is not kept.
    return sendJson(request, response, 503, { error: "Busy receiving other uploads. Please try again in a moment." }, { "Retry-After": "5", Connection: "close" });
  }
  if (upload) uploadsInFlight += 1;
  try {
    return await forwardToApi(request, response, { method, headers, upstreamPath, search: url.search, limit: upload ? MAX_UPLOAD_BODY : MAX_FORM_BODY, carriesBody: changes, route, session, secure });
  } finally {
    if (upload) uploadsInFlight -= 1;
  }
}

/** The Set-Cookie header a call's answer carries, if the session changed on the way. */
function cookieHeaders(session) {
  return session.set.length ? { "Set-Cookie": session.set } : {};
}

/**
 * Spend the refresh token for a new pair, for a call that is about to be
 * made. Afterwards `session.access` is the new access token, or "" when the
 * refresh was refused (the session is then ended here too).
 */
async function renewSession(session, headers, secure) {
  if (!session.refresh) return;
  try {
    const answer = await fetch(`${config.apiBase}${REFRESH_PATH}`, {
      method: "POST",
      headers: { ...headers, Authorization: `Bearer ${session.refresh}`, "Content-Type": "application/json" },
      body: "{}",
      redirect: "manual",
      signal: AbortSignal.timeout(config.apiTimeoutMs),
    });
    const tokens = answer.ok ? tokensIn(Buffer.from(await answer.arrayBuffer())) : null;
    if (tokens) {
      session.access = tokens.access_token;
      if (tokens.refresh_token) session.refresh = tokens.refresh_token;
      session.set = sessionCookies(tokens, { secure });
      return;
    }
    if (answer.status === 401 || answer.status === 403 || answer.status === 422) {
      // Spent, revoked or the account is closed: signed out, here as there.
      session.access = "";
      session.refresh = "";
      session.set = clearedCookies({ secure });
    }
  } catch (error) {
    // RegEx did not answer: the call goes on unsigned, the cookies are kept for next time.
    log("error", "Customer session could not be renewed", { reason: error?.name === "TimeoutError" ? "timeout" : String(error?.message || error) });
  }
}

async function forwardToApi(request, response, { method, headers, upstreamPath, search, limit, carriesBody, route, session, secure }) {
  const body = carriesBody ? await readBody(request, limit) : undefined;

  const ask = () =>
    fetch(`${config.apiBase}${upstreamPath}${search}`, {
      method,
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(config.apiTimeoutMs),
    });

  try {
    let answer = await ask();
    // The access token ran out between two calls: renewed once, and the call
    // asked again. A 401 means RegEx did nothing with it, so asking again is safe.
    const usedSession = Boolean(session.access) && headers.Authorization === `Bearer ${session.access}`;
    if (answer.status === 401 && usedSession && session.refresh && !ISSUING.has(route) && route !== LOGOUT) {
      session.access = "";
      await renewSession(session, headers, secure);
      if (session.access) {
        headers.Authorization = `Bearer ${session.access}`;
        answer = await ask();
      } else {
        delete headers.Authorization;
      }
    }
    let payload = Buffer.from(await answer.arrayBuffer());
    const passed = { "Cache-Control": "no-store" };
    for (const name of ["content-disposition", "retry-after", "www-authenticate"]) {
      const value = answer.headers.get(name);
      if (value) passed[name] = value;
    }
    if (ISSUING.has(route)) {
      // Signed in (or renewed): the tokens become cookies, and never reach the page.
      const tokens = answer.ok ? tokensIn(payload) : null;
      if (tokens) {
        session.set = sessionCookies(tokens, { secure });
        payload = withoutTokens(payload);
      } else if (answer.status === 401 || answer.status === 403) {
        session.set = route === `POST ${REFRESH_PATH}` ? clearedCookies({ secure }) : session.set;
      }
    } else if (route === LOGOUT) {
      session.set = clearedCookies({ secure });
    } else if (answer.status === 401 && usedSession) {
      // RegEx no longer knows this sign-in, and it could not be renewed.
      session.set = clearedCookies({ secure });
    }
    return send(request, response, {
      status: answer.status,
      body: payload,
      contentType: answer.headers.get("content-type") || "application/json; charset=utf-8",
      headers: { ...passed, ...cookieHeaders(session) },
      // One visitor's own answer: nothing of it is kept here.
      remember: false,
    });
  } catch (error) {
    log("error", "API proxy request failed", {
      path: upstreamPath,
      reason: error?.name === "TimeoutError" ? "timeout" : String(error?.message || error),
      cause: error?.cause?.code || null,
    });
    // 502, not 500: the storefront is fine, the shop's API did not answer.
    return sendJson(request, response, 502, { error: "The pharmacy's service is temporarily unavailable." }, cookieHeaders(session));
  }
}

/* ------------------------------------------------------------------ */
/* The files a crawler asks the root of a site for                     */
/* ------------------------------------------------------------------ */

const CRAWLER_ROUTES = {
  "/robots.txt": { upstream: "/public/robots.txt", type: "text/plain; charset=utf-8", fallback: "robots.txt" },
  "/sitemap.xml": { upstream: `/public/sitemap.xml?paths=${PATHS}`, type: "application/xml; charset=utf-8", merge: true },
  "/feeds/google-merchant.xml": { upstream: `/public/feeds/google-merchant.xml?paths=${PATHS}`, type: "application/xml; charset=utf-8" },
  "/blog/feed.rss": { upstream: `/public/blogs/feed.rss?paths=${PATHS}`, type: "application/rss+xml; charset=utf-8" },
};

/** This storefront's own pages for the sitemap: which to add, which to keep out. */
async function sitemapPages(site) {
  const common = await pages.common(site.origin);
  const shop = shopFrom(common, { brandKey: site.brand });
  const add = ["/products", "/about", "/contact", "/cookies"];
  for (const key of publishedPolicies(shop.facts)) add.push(POLICY_PAGES[key].path);
  // Every category with products belongs in the sitemap. RegEx lists a
  // category only when a slug is stored on its record, and the categories an
  // ERP link creates have none.
  for (const category of shop.categories) {
    if (category.productCount > 0) add.push(buildCategoryLink(category));
  }
  // A category with nothing in it is served, as `noindex`. RegEx lists it.
  const drop = shop.categories.filter((category) => category.productCount === 0).map((category) => buildCategoryLink(category));
  const absolute = (pathname) => `${site.origin}${pathname}`;
  return { add: add.map(absolute), drop: drop.map(absolute) };
}

/**
 * The shop's own addresses in a sitemap, a feed or robots.txt, moved onto this
 * address.
 *
 * RegEx writes the addresses it knows the shop by, which is one web address
 * for the whole company. Both pharmacies serve the same pages, so each
 * address's sitemap and feeds name its own: <loc> and <link> (and
 * <g:link>) are rewritten to this site's origin. Pictures (<image:loc>,
 * <g:image_link>) live elsewhere and are left as they are. So is the
 * `Sitemap:` line of robots.txt, which RegEx also writes with that one
 * address: left alone, the second pharmacy's robots.txt sent crawlers to the
 * first one's sitemap.
 */
export function rehome(text, origin) {
  if (!origin) return text;
  return String(text)
    .replace(/<(loc|link|g:link)>\s*https?:\/\/[^/<\s]+/g, (match, tag) => `<${tag}>${origin}`)
    .replace(/^(sitemap:[ \t]*)https?:\/\/[^/\s]+/gim, (match, label) => `${label}${origin}`);
}

async function serveCrawlerFile(request, response, route, site) {
  const origin = site.origin;
  try {
    // Kept like any other answer. RegEx builds a sitemap or a feed from the
    // whole catalogue, and allows each address only so many of them a minute —
    // and every request made here comes from this server's one address. Asked
    // afresh each time, anyone reloading /sitemap.xml could use that allowance
    // up and leave the next real crawler with an error.
    const answer = await upstream.getRaw(route.upstream, { origin, accept: route.type.split(";")[0], timeout: config.apiTimeoutMs });
    if (answer.status !== 200) throw new Error(answer.error || `upstream returned ${answer.upstreamStatus || "nothing"}`);
    let body = answer.body;
    if (origin) {
      // Moved onto this address first, so the merge compares like with like.
      body = Buffer.from(rehome(body.toString("utf8"), origin));
    }
    if (route.merge && origin) {
      body = Buffer.from(mergeSitemap(body.toString("utf8"), await sitemapPages(site)));
    }
    // The merchant feed says what it left out and why in these two headers.
    // Without them a shorter feed is indistinguishable from a smaller shop.
    const headers = { "Cache-Control": "public, max-age=900" };
    for (const name of ["X-Feed-Items", "X-Feed-Skipped"]) {
      const value = answer.headers?.[name.toLowerCase()];
      if (value) headers[name] = value;
    }
    return send(request, response, { status: 200, body, contentType: route.type, headers });
  } catch (error) {
    log("error", "Crawler file could not be fetched from the API", {
      path: route.upstream,
      reason: error?.name === "TimeoutError" ? "timeout" : String(error?.message || error),
    });

    // robots.txt is the one file that must never answer 5xx: a failed robots
    // is read as "crawl nothing" and the site drops out of search until it
    // recovers. The copy shipped in the build is served instead.
    if (route.fallback) {
      let local = "User-agent: *\nAllow: /\n";
      try {
        local = await readFile(path.join(distDir, route.fallback), "utf8");
      } catch {
        // No copy in this build; the permissive default above stands.
      }
      return send(request, response, { status: 200, body: local, contentType: route.type, headers: { "Cache-Control": "public, max-age=300" } });
    }
    // A sitemap or feed is safe to fail: the crawler tries again later, which
    // is better than one built from part of a catalogue.
    return sendJson(request, response, 503, { error: "Temporarily unavailable." }, { "Retry-After": "300" });
  }
}

async function serveManifest(request, response, site) {
  const brand = BRANDS[site.brand] || BRANDS[DEFAULT_BRAND];
  return send(request, response, {
    status: 200,
    contentType: "application/manifest+json; charset=utf-8",
    headers: { "Cache-Control": "public, max-age=3600" },
    body: JSON.stringify({
      name: `${brand.name}, ${brand.town}`,
      short_name: brand.shortName,
      start_url: "/",
      display: "browser",
      background_color: "#FFFFFF",
      theme_color: brand.themeColor,
      icons: [
        { src: `/brands/${brand.key}/icon-192.png`, sizes: "192x192", type: "image/png" },
        { src: `/brands/${brand.key}/icon-512.png`, sizes: "512x512", type: "image/png" },
      ],
    }),
  });
}

/* ------------------------------------------------------------------ */
/* /events and /webhooks/regex — "the shop changed something"          */
/* ------------------------------------------------------------------ */

// Every open page holds one of these for as long as it is open, and behind
// nginx each is a connection held on both sides. So there is a ceiling on how
// many, and a much lower one per visitor: without the second, one machine
// could take every place and leave no live updates for anybody else.
const eventClients = new Set();
const eventClientsByAddress = new Map();
const MAX_EVENT_CLIENTS = 1000;
const MAX_EVENT_CLIENTS_PER_ADDRESS = 8;
const processedDeliveries = new Map();

function openEventStream(request, response) {
  // A stream is something to read. HEAD would be answered with one that
  // nobody reads and nothing ends.
  if (request.method !== "GET") {
    return sendJson(request, response, 405, { error: "Method not allowed" }, { Allow: "GET" });
  }
  const address = clientAddress(request);
  const held = eventClientsByAddress.get(address) || 0;
  if (eventClients.size >= MAX_EVENT_CLIENTS || held >= MAX_EVENT_CLIENTS_PER_ADDRESS) {
    return sendJson(request, response, 503, { error: "Too many listeners" }, { "Retry-After": "60" });
  }
  eventClientsByAddress.set(address, held + 1);
  response.statusCode = 200;
  response.setHeader("Content-Type", "text/event-stream");
  response.setHeader("Cache-Control", "no-cache, no-transform");
  response.setHeader("Connection", "keep-alive");
  // Nginx buffers proxied responses by default, which would hold every frame.
  response.setHeader("X-Accel-Buffering", "no");
  response.write(": connected\n\n");
  eventClients.add(response);

  const heartbeat = setInterval(() => {
    try {
      response.write(": heartbeat\n\n");
    } catch {
      // The close handler below tidies up.
    }
  }, 25000);
  // The response's own "close": the connection has gone. (The request's fires
  // when the request has been read, which for a stream is not the same thing.)
  let left = false;
  const leave = () => {
    if (left) return;
    left = true;
    clearInterval(heartbeat);
    eventClients.delete(response);
    const remaining = (eventClientsByAddress.get(address) || 1) - 1;
    if (remaining > 0) eventClientsByAddress.set(address, remaining);
    else eventClientsByAddress.delete(address);
  };
  response.on("close", leave);
  response.on("error", leave);
  return undefined;
}

function broadcast(message) {
  const frame = `data: ${JSON.stringify(message)}\n\n`;
  for (const client of eventClients) {
    try {
      client.write(frame);
    } catch {
      eventClients.delete(client);
    }
  }
}

async function receiveWebhook(request, response) {
  if (!config.webhookSecret) {
    return sendJson(request, response, 503, { error: "Webhook receiver is not configured" });
  }
  if (!String(request.headers["content-type"] || "").toLowerCase().includes("application/json")) {
    return sendJson(request, response, 415, { error: "Content-Type must be application/json" });
  }

  const rawBody = await readBody(request, MAX_WEBHOOK_BODY);
  if (!rawBody.length) return sendJson(request, response, 400, { error: "Empty webhook body" });

  const timestamp = String(request.headers["x-regex-timestamp"] || "");
  const signature = String(request.headers["x-regex-signature"] || "");
  const deliveryId = String(request.headers["x-regex-delivery"] || "");
  const headerEvent = String(request.headers["x-regex-event"] || "");

  if (!isFreshTimestamp(timestamp)) {
    return sendJson(request, response, 401, { error: "Stale or invalid webhook timestamp" });
  }
  if (!verifyRegexSignature({ secret: config.webhookSecret, timestamp, rawBody, signature })) {
    return sendJson(request, response, 401, { error: "Invalid webhook signature" });
  }
  if (!deliveryId) return sendJson(request, response, 400, { error: "Missing delivery identifier" });

  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [id, receivedAt] of processedDeliveries) {
    if (receivedAt < cutoff) processedDeliveries.delete(id);
  }
  // A delivery is known by its id and by what it says. The signature covers
  // the time and the body but not the id, so a copy of a real delivery sent
  // again under a new id would pass every check above — and each one empties
  // everything this server holds and wakes every open page.
  const contentId = `sha256:${createHash("sha256").update(`${timestamp}.`).update(rawBody).digest("hex")}`;
  if (processedDeliveries.has(deliveryId) || processedDeliveries.has(contentId)) {
    return sendJson(request, response, 200, { received: true, duplicate: true });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return sendJson(request, response, 400, { error: "Invalid JSON body" });
  }

  const event = readWebhookEvent(payload, headerEvent);
  const bodyEvent = payload?.type || payload?.event || "";
  const kind = eventKind(event);
  if (!kind) return sendJson(request, response, 400, { error: "Not a RegEx event" });
  if (headerEvent && bodyEvent && headerEvent !== bodyEvent) {
    return sendJson(request, response, 400, { error: "Webhook event mismatch" });
  }

  processedDeliveries.set(deliveryId, Date.now());
  processedDeliveries.set(contentId, Date.now());
  log("info", "RegEx webhook received", {
    delivery_id: deliveryId,
    event,
    kind,
    order_reference: kind === "order" ? readOrderReference(payload) : null,
  });

  // The pages built from the old records are out of date from this moment.
  if (eventChangesPages(event)) upstream.invalidate();
  // Open pages are told that something changed and what kind of thing — never
  // the payload, which for an order carries a customer's details.
  if (kind !== "ignored" && kind !== "test") broadcast(browserMessage(event, payload));

  return sendJson(request, response, 200, { received: true });
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

let templatePromise = null;
const templatePath = path.resolve(distDir, "index.html");

async function template(url = "/") {
  // In --dev the template is the source index.html, run through Vite so the
  // page loads the app's live modules; read afresh each time, like the app.
  if (vite) return vite.transformIndexHtml(url, await readFile(path.join(rootDir, "index.html"), "utf8"));
  templatePromise ||= readFile(path.join(distDir, "index.html"), "utf8")
    .then((html) => {
      if (!hasMarkers(html)) {
        log("error", "dist/index.html has no page markers — pages will be served without their content. Rebuild with `npm run build`.");
      }
      return html;
    })
    .catch((error) => {
      // Not remembered: a file that could not be read this once (a build in
      // progress, say) is read again for the next page, instead of every page
      // failing until the server is restarted.
      templatePromise = null;
      throw error;
    });
  return templatePromise;
}

async function servePage(request, response, url, site) {
  const result = await pages.resolve(url.pathname, url.search, { brandKey: site.brand, origin: site.origin, sites: sitesByBrand });

  if (result.kind === "redirect") {
    return sendRedirect(request, response, result.location, result.status || 301);
  }

  // RegEx's analytics, inert until the visitor allows statistics; the company's
  // euid is its tracking id.
  const company = result.config?.common?.company || {};
  const tracking = trackingElement({
    trackingId: company.company_euid || "",
    tenant: config.tenant,
    apiBase: config.apiBase,
    siteHosts: siteHosts(),
  });

  const html = composeDocument(await template(`${url.pathname}${url.search}`), {
    head: result.head || "",
    body: result.body || "",
    config: result.config,
    tracking,
    brand: result.brand,
  });

  return send(request, response, {
    status: result.status,
    body: html,
    contentType: "text/html; charset=utf-8",
    headers: {
      "Cache-Control": "no-cache",
      ...SECURITY_HEADERS,
      // Only over https: a browser ignores it over http, and a page sent there
      // has not been reached the way the header promises.
      ...(config.hstsMaxAge > 0 && servedOverHttps(request) ? { "Strict-Transport-Security": `max-age=${config.hstsMaxAge}` } : {}),
      ...(result.headers || {}),
    },
  });
}

/* ------------------------------------------------------------------ */
/* Every request                                                       */
/* ------------------------------------------------------------------ */

async function handle(request, response) {
  let url;
  try {
    url = new URL(request.url || "/", "http://storefront.internal");
    // A percent-escape that decodes to nothing (%FF, %E0%A4%A) is not an address.
    decodeURIComponent(url.pathname);
  } catch {
    return sendJson(request, response, 400, { error: "Bad request" });
  }
  const pathname = url.pathname;
  // Nor is one carrying a NUL or another control character: the filesystem
  // refuses it, and it has no business being sent on to the shop's API.
  // Nor an encoded backslash: no address here has one, and the next thing to
  // read the path may take it for a separator.
  if (/%(0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(pathname)) {
    return sendJson(request, response, 400, { error: "Bad request" });
  }
  const method = request.method || "GET";
  const reading = method === "GET" || method === "HEAD";

  if (pathname === "/healthz") {
    return sendJson(request, response, 200, { ok: true });
  }
  if (pathname === "/webhooks/regex/health") {
    return sendJson(request, response, config.webhookSecret ? 200 : 503, { ok: Boolean(config.webhookSecret), receiver: "regex", configured: Boolean(config.webhookSecret) });
  }
  if (pathname === "/webhooks/regex") {
    if (method !== "POST") return sendJson(request, response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    return receiveWebhook(request, response);
  }
  // From here on the answer depends on which pharmacy's address is asked for.
  const site = siteFor(request, url);
  if (site.kind === "refuse") return refuseUnknownHost(request, response);
  if (site.kind === "redirect") {
    // Only a page or a file is moved; a call to /api from an address that is
    // not the shop's is not answered as if it were.
    if (pathname === "/api" || pathname.startsWith("/api/") || !reading) {
      return sendJson(request, response, 421, { error: "This address is not served here." });
    }
    return sendRedirect(request, response, site.location);
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return proxyToApi(request, response, url, site);
  }

  if (!reading) {
    return sendJson(request, response, 405, { error: "Method not allowed" }, { Allow: "GET, HEAD" });
  }

  if (pathname === "/events") return openEventStream(request, response);

  // Ahead of the files in dist/: the build's robots.txt is only the fallback.
  const crawlerRoute = CRAWLER_ROUTES[pathname];
  if (crawlerRoute) return serveCrawlerFile(request, response, crawlerRoute, site);
  if (pathname === "/site.webmanifest") return serveManifest(request, response, site);

  // --dev: the app's source and Vite's own client, served by Vite.
  if (vite && pathname !== "/" && !(await findFile(distDir, pathname))) {
    // Vite either answers (and the response finishes) or passes it on.
    const answered = await new Promise((resolve) => {
      response.once("finish", () => resolve(true));
      response.once("close", () => resolve(true));
      vite.middlewares(request, response, () => resolve(false));
    });
    if (answered || response.headersSent) return undefined;
  }

  // A real file — a script, a stylesheet, an icon. index.html is not one of
  // them: it is the template every page is written into, never a page itself.
  if (pathname !== "/") {
    const filePath = await findFile(distDir, pathname);
    // Compared as the file found, not as the address asked for: /%69ndex.html
    // is the same file under another spelling.
    const isTemplate = Boolean(filePath) && path.resolve(filePath) === templatePath;
    if (filePath && !isTemplate) return sendFile(request, response, filePath, pathname);

    // Plainly a request for a file, and the file is not here: 404, not a page.
    // Both halves of the test matter. A product slug can contain a full stop
    // ("5.11-boot"), so the ending has to look like an extension AND the
    // browser has to not be asking for a page — a navigation always sends
    // Accept: text/html, a request for an image or a script never does.
    const wantsPage = String(request.headers.accept || "").includes("text/html");
    if (!isTemplate && (pathname.startsWith("/assets/") || (looksLikeAsset(pathname) && !wantsPage))) {
      return sendJson(request, response, 404, { error: "Not found" });
    }
  }

  return servePage(request, response, url, site);
}

const server = createServer((request, response) => {
  // Awaited inside one try, so a handler that rejects is answered rather than
  // left as an unhandled rejection — which ends the process, and with it the
  // shop, for every visitor.
  handle(request, response).catch((error) => {
    log("error", "Request failed", { path: request.url, reason: String(error?.message || error) });
    if (response.headersSent) {
      response.end();
      return;
    }
    const status = Number(error?.status) || 500;
    // Whatever of the request has not been read is not going to be.
    if (error?.closeConnection) response.setHeader("Connection", "close");
    sendJson(request, response, status, { error: status === 500 ? "Internal server error" : String(error.message) });
  });
});

// Nothing a visitor can send should be able to stop the server.
process.on("unhandledRejection", (reason) => log("error", "Unhandled rejection", { reason: String(reason?.message || reason) }));

if (devMode) {
  const { createServer: createViteServer } = await import("vite");
  // Live reload rides on this server's own port. Vite's default in middleware
  // mode is a separate server on port 24678, which only one `npm run dev` on a
  // machine can have: a second one logged "Port 24678 is already in use", and
  // its pages then sent their reload socket to the first one's, which refuses it
  // (an uncaught "WebSocket closed without opened" on every page).
  vite = await createViteServer({ root: rootDir, server: { middlewareMode: true, ws: { server } }, appType: "custom" });
}

server.listen(config.port, "0.0.0.0", () => {
  log("info", `Storefront listening on port ${config.port}`, {
    api: config.apiBase,
    api_key: config.apiKey ? "configured" : "not set",
    tenant: config.tenant || "not set",
    sites: sites.length ? sites.map((site) => `${site.brand}=${site.origin}`) : "(any host; ?brand= previews the other pharmacy)",
    mode: devMode ? "dev (Vite)" : "built",
    webhook_receiver: "/webhooks/regex",
    webhook_configured: Boolean(config.webhookSecret),
  });
  // Read the shop's details and the first products now, so the first visitor
  // after a restart does not wait for them. Only possible when the sites are
  // configured: what RegEx answers depends on the address.
  for (const site of sites) {
    pages.common(site.origin).catch(() => {});
    upstream.getRaw("/public/products?page=1&per_page=24", { origin: site.origin }).catch(() => {});
  }
  if (config.legacyKeyInUse) {
    log("info", "The API key was read from VITE_REGEX_API_KEY. Rename it to PUBLIC_API_KEY (and VITE_REGEX_API_URL / VITE_REGEX_TENANT to PUBLIC_API_BASE_URL / PUBLIC_TENANT).");
  }
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    for (const client of eventClients) client.end();
    vite?.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
