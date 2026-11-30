// Kizazi is one brand; the second-address, sister-link, ?brand= switching and prescription-upload tests were removed with the second pharmacy.
/**
 * The real server, started as a process, against a stand-in for the shop's API.
 *
 * Everything else is tested piece by piece; this is the one place that proves
 * the pieces are wired together: that the key goes upstream and never to a
 * browser, that each web address is its own pharmacy and cannot be made to
 * write the other's page or to send a visitor to somebody else's site, that a
 * signed webhook reaches an open page, and that the things a stranger can send
 * do not stop the server.
 *
 * Nothing here needs the React build. The server is given a throwaway dist/
 * holding a tiny page template and an app that draws a marker instead of the
 * shop, so the tests are fast and say nothing about how a page looks.
 *
 * fetch cannot write a Host header, and the address a request is for is the
 * Host header, so requests are made with node:http.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { BRANDS } from "../src/shared/brands.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const API_KEY = "test-key-do-not-leak-7f3a";
const SECRET = "whsec_integration";
// The shop's address, as the deployment names them in SITES.
const KIZAZI = "kizazi.test";
const SITES = `kizazi=https://${KIZAZI}`;
// The one address RegEx knows the company by. It writes this into its sitemaps
// and feeds, whichever of the two addresses asked.
const REGEX_ADDRESS = "https://shop.test";

/* ------------------------------------------------------------------ */
/* The stand-in for the shop's API                                     */
/* ------------------------------------------------------------------ */

let api;
let apiPort;
let apiDown = false;
let apiRefusing = false;
const seen = [];

const product = { id: 7, name: "PANADOL 500MG", canonical_url: "/products/panadol-500mg", price: 50, currency: "KES", category_id: 1, category_name: "Pain" };
const categories = [
  { id: 1, name: "Pain", slug: "pain", product_count: 1 },
  { id: 2, name: "Empty", slug: "empty", product_count: 0 },
];

const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${REGEX_ADDRESS}</loc>
  </url>
  <url>
    <loc>${REGEX_ADDRESS}/product/panadol-500mg</loc>
    <image:image><image:loc>https://cdn.example/panadol.jpg</image:loc></image:image>
  </url>
  <url>
    <loc>${REGEX_ADDRESS}/category/empty</loc>
  </url>
</urlset>
`;

const MERCHANT_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel>
  <title>Test Pharmacy</title>
  <link>${REGEX_ADDRESS}</link>
  <item><g:id>7</g:id><title>PANADOL 500MG</title><link>${REGEX_ADDRESS}/product/panadol-500mg</link><g:link>${REGEX_ADDRESS}/product/panadol-500mg</g:link><g:image_link>https://cdn.example/panadol.jpg</g:image_link></item>
</channel></rss>
`;

const BLOG_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>Test Pharmacy</title>
  <link>${REGEX_ADDRESS}/blog</link>
  <item><title>Sleep</title><link>${REGEX_ADDRESS}/blog/sleep</link></item>
</channel></rss>
`;

/** [status, payload, content type, extra headers] for what the server asked the API for. */
function apiAnswer(request, body) {
  const url = new URL(request.url, "http://api");
  seen.push({ method: request.method, path: url.pathname, search: url.search, headers: request.headers, body });
  if (apiDown) return [503, { error: "down" }];
  if (apiRefusing) return [401, { error: "Invalid API key" }];
  const pathname = url.pathname;
  if (pathname === "/public/company") return [200, { company_name: "Test Pharmacy", company_euid: "euid-test" }];
  if (pathname === "/public/categories") return [200, { categories }];
  if (pathname === "/public/products") {
    return url.searchParams.get("category_id") === "999" ? [200, { products: [], total: 0, pages: 0 }] : [200, { products: [product], total: 1, pages: 1 }];
  }
  if (pathname === "/public/products/by-slug/panadol-500mg") return [200, product];
  if (pathname === "/public/storefront/content") return [200, { customised: [], contact: {}, terms: {}, payment: {}, content: {} }];
  if (pathname === "/public/customers/login") {
    const sent = JSON.parse(body || "{}");
    if (sent.password !== "right-password") return [401, { error: "Wrong email or password" }];
    return [200, { customer: { full_name: "Wanjiku M", email: sent.email }, access_token: "access-token-one", refresh_token: "refresh-token-one", expires_in: 3600, refresh_expires_in: 2592000 }];
  }
  if (pathname === "/public/customers/refresh") {
    if (request.headers.authorization !== "Bearer refresh-token-one") return [401, { error: "Token has been revoked" }];
    return [200, { access_token: "access-token-two", refresh_token: "refresh-token-two", expires_in: 3600, refresh_expires_in: 2592000 }];
  }
  if (pathname === "/public/customers/logout") return [200, { message: "Logged out successfully" }];
  if (pathname === "/public/customers/me") {
    if (!request.headers.authorization) return [401, { error: "Missing Authorization Header" }];
    if (request.headers.authorization === "Bearer access-token-expired") return [401, { error: "Token has expired" }];
    return [200, { email: "me@example.com" }];
  }
  if (pathname === "/public/search-misses") return [202, { saved: true }];
  if (pathname === "/public/orders/checkout") return [201, { tracking_number: "T-1" }];
  if (pathname === "/public/robots.txt") return [200, `User-agent: *\nAllow: /\nSitemap: ${REGEX_ADDRESS}/sitemap.xml\n`, "text/plain"];
  if (pathname === "/public/sitemap.xml") return [200, SITEMAP, "application/xml"];
  if (pathname === "/public/feeds/google-merchant.xml") return [200, MERCHANT_FEED, "application/xml", { "X-Feed-Items": "1", "X-Feed-Skipped": "no price: 2" }];
  if (pathname === "/public/blogs/feed.rss") return [200, BLOG_FEED, "application/rss+xml"];
  return [404, { error: "not found" }];
}

const calls = (pathname) => seen.filter((entry) => entry.path === pathname);

/* ------------------------------------------------------------------ */
/* The storefront, started with a build of its own                     */
/* ------------------------------------------------------------------ */

let dist;
let main;

// dist/client/index.html as vite writes it, shrunk: the three markers the
// server fills in, the brand attribute it sets, and the script it must keep.
const TEMPLATE =
  '<!doctype html><html lang="en" data-brand="kizazi"><head><!-- seo:start --><title>x</title><!-- seo:end --></head>' +
  '<body><div id="root"><!-- app:html --></div><!-- app:config --><script type="module" src="/assets/app.js"></script></body></html>';

/**
 * The app as dist/server/entry-server.js has it, with no React: a marker that
 * names the pharmacy the server asked for, and the products it was given to
 * draw. (Written to the file with toString(), so it must use nothing outside.)
 */
function render(initial) {
  const { product: one, products = [] } = initial.page || {};
  const list = products.map((card) => `<li>${card.name}</li>`).join("");
  return `<main data-fake-render="${initial.brandKey}"><h1>${one?.name || initial.url}</h1><ul>${list}</ul></main>`;
}

async function writeDist() {
  const root = await mkdtemp(path.join(os.tmpdir(), "storefront-dist-"));
  await mkdir(path.join(root, "client", "assets"), { recursive: true });
  await mkdir(path.join(root, "server"));
  await writeFile(path.join(root, "package.json"), '{"type":"module"}');
  await writeFile(path.join(root, "client", "index.html"), TEMPLATE);
  await writeFile(path.join(root, "client", "assets", "app.js"), "console.log('app')");
  await writeFile(path.join(root, "client", "robots.txt"), "User-agent: *\nAllow: /\n# fallback copy\n");
  await writeFile(path.join(root, "server", "entry-server.js"), `export ${render.toString()}\n`);
  return root;
}

function freePort() {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Starts the server on a port of its own; `sites` is its SITES setting ("" is a laptop's). */
async function startStorefront({ sites }) {
  const port = await freePort();
  const output = [];
  const child = spawn(process.execPath, [path.join(here, "..", "server.mjs")], {
    env: {
      PATH: process.env.PATH,
      PORT: String(port),
      PUBLIC_API_BASE_URL: `http://127.0.0.1:${apiPort}`,
      PUBLIC_API_KEY: API_KEY,
      PUBLIC_TENANT: "test-tenant",
      REGEX_WEBHOOK_SIGNING_SECRET: SECRET,
      CATALOGUE_CACHE_SECONDS: "60",
      SITES: sites,
      STOREFRONT_DIST: dist,
      STOREFRONT_NO_ENV_FILES: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  // Read, so a full pipe can never stall the server; shown if it does not start.
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => output.push(String(chunk)));
  let exited = false;
  child.once("exit", () => {
    exited = true;
  });

  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (exited) break;
    try {
      const answer = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (answer.ok) return { port, child, output };
    } catch {
      // not yet
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  child.kill("SIGKILL");
  throw new Error(`server did not start:\n${output.join("")}`);
}

async function stopStorefront({ child }) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const gone = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  await gone;
}

/** The server's own reads at start (the shop's details, the first products) are over. */
async function startupReadsDone() {
  let last = -1;
  while (seen.length !== last) {
    last = seen.length;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

before(async () => {
  api = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const [status, payload, type = "application/json", headers = {}] = apiAnswer(request, Buffer.concat(chunks).toString("utf8"));
      response.writeHead(status, { "Content-Type": type, ...headers });
      response.end(typeof payload === "string" ? payload : JSON.stringify(payload));
    });
  });
  await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
  apiPort = api.address().port;

  dist = await writeDist();
  main = await startStorefront({ sites: SITES });
  await startupReadsDone();
});

let laptopServer = null;

/** A second server with no SITES, as on a laptop; started the first time a test asks for it. */
async function laptop() {
  laptopServer ||= startStorefront({ sites: "" });
  return laptopServer;
}

after(async () => {
  if (main) await stopStorefront(main);
  if (laptopServer) await stopStorefront(await laptopServer);
  if (api) {
    api.closeAllConnections();
    await new Promise((resolve) => api.close(resolve));
  }
  if (dist) await rm(dist, { recursive: true, force: true });
});

/* ------------------------------------------------------------------ */
/* Making requests                                                     */
/* ------------------------------------------------------------------ */

/** What node:http received, answered the way fetch answers (compressed bodies unpacked, the header kept). */
function answerFrom(incoming, raw) {
  const encoding = incoming.headers["content-encoding"];
  const body = encoding === "br" ? brotliDecompressSync(raw) : encoding === "gzip" ? gunzipSync(raw) : raw;
  return new Response(body.length ? body : null, { status: incoming.statusCode, headers: incoming.headers });
}

/** One request to a storefront, made as a visitor of the address `host`. */
function visit(server, pathname, { host = KIZAZI, method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest({ host: "127.0.0.1", port: server.port, path: pathname, method, headers: { Host: host, ...headers }, agent: false }, (incoming) => {
      const chunks = [];
      incoming.on("data", (chunk) => chunks.push(chunk));
      incoming.on("end", () => resolve(answerFrom(incoming, Buffer.concat(chunks))));
      incoming.on("error", reject);
    });
    outgoing.setTimeout(10000, () => outgoing.destroy(new Error(`no answer to ${method} ${pathname}`)));
    outgoing.on("error", reject);
    outgoing.end(body);
  });
}

/** On the Kizazi address unless `host` says otherwise. */
const get = (pathname, options) => visit(main, pathname, options);

/** A page as a browser asks for it: only a navigation says it wants HTML. */
const getPage = (pathname, { headers, ...options } = {}) => get(pathname, { ...options, headers: { Accept: "text/html", ...headers } });

/** An open page's event stream. `until` waits for what it has been sent to match. */
function openEventStream({ server = main, host = KIZAZI } = {}) {
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest({ host: "127.0.0.1", port: server.port, path: "/events", headers: { Host: host }, agent: false }, (incoming) => {
      let text = "";
      incoming.setEncoding("utf8");
      incoming.on("data", (chunk) => {
        text += chunk;
      });
      // Closing it from this side ends both with an error nobody needs to hear of.
      incoming.on("error", () => {});
      outgoing.on("error", () => {});
      resolve({
        status: incoming.statusCode,
        headers: incoming.headers,
        close: () => outgoing.destroy(),
        async until(pattern) {
          for (let attempt = 0; attempt < 200; attempt += 1) {
            if (pattern.test(text)) return text;
            await new Promise((wait) => setTimeout(wait, 10));
          }
          throw new Error(`the event stream never sent ${pattern}; it sent ${JSON.stringify(text)}`);
        },
      });
    });
    outgoing.on("error", reject);
    outgoing.end();
  });
}

function sign(timestamp, body) {
  return `sha256=${createHmac("sha256", SECRET).update(`${timestamp}.`).update(body).digest("hex")}`;
}

function deliver(event, payload, { signature, delivery = `d-${Math.random()}`, id = `e-${Math.random()}`, timestamp = String(Math.floor(Date.now() / 1000)), host } = {}) {
  // Like RegEx's, every body carries an id of its own.
  const body = JSON.stringify({ id, type: event, ...payload });
  return get("/webhooks/regex", {
    method: "POST",
    host,
    headers: {
      "Content-Type": "application/json",
      "X-RegEx-Event": event,
      "X-RegEx-Delivery": delivery,
      "X-RegEx-Timestamp": timestamp,
      "X-RegEx-Signature": signature || sign(timestamp, body),
    },
    body,
  });
}

/** A change in the shop: everything the server holds is thrown away. */
const flush = () => deliver("dashboard.product.updated", {});

// Every test starts with the API answering, nothing held by the server, and no
// calls on record, so none depends on what another left behind.
beforeEach(async () => {
  apiDown = false;
  apiRefusing = false;
  assert.equal((await flush()).status, 200);
  seen.length = 0;
});

const titleOf = (html) => /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
const canonicalOf = (html) => /<link rel="canonical" href="([^"]*)">/.exec(html)?.[1] ?? "";
const brandOf = (html) => /<html[^>]* data-brand="([^"]*)"/.exec(html)?.[1] ?? "";
/** What the page hands the browser to take over from. */
const settingsOf = (html) => JSON.parse(/window\.__STOREFRONT__=(.*?)<\/script>/s.exec(html)[1]);

/* ------------------------------------------------------------------ */
/* The pages, the API and the files                                    */
/* ------------------------------------------------------------------ */

test("a page over https tells the browser to keep to https; over http it does not", async () => {
  const secure = await getPage("/", { headers: { "X-Forwarded-Proto": "https" } });
  assert.equal(secure.status, 200);
  assert.equal(secure.headers.get("strict-transport-security"), "max-age=31536000");
  await secure.text();
  const plain = await getPage("/");
  assert.equal(plain.headers.get("strict-transport-security"), null);
  await plain.text();
});

test("a page arrives written out, and the key is nowhere in it", async () => {
  const answer = await getPage("/product/panadol-500mg");
  assert.equal(answer.status, 200);
  assert.match(answer.headers.get("content-type"), /text\/html/);
  assert.equal(answer.headers.get("cache-control"), "no-cache");
  assert.equal(answer.headers.get("x-content-type-options"), "nosniff");
  const html = await answer.text();
  assert.ok(html.includes("<h1>PANADOL 500MG</h1>"));
  assert.match(titleOf(html), /^PANADOL 500MG/);
  assert.ok(html.includes('"@type":"Product"'));
  // The browser takes over from the data the page was written from; the key is not in it.
  assert.ok(html.includes("window.__STOREFRONT__="));
  assert.ok(!html.includes(API_KEY));
  assert.ok(!html.includes("test-tenant") || html.includes('var TENANT_KEY = "test-tenant"'));
});

test("the key and the tenant go to the API with every call, from the server", async () => {
  await get("/api/public/company");
  const call = calls("/public/company").at(-1);
  assert.equal(call.headers["x-api-key"], API_KEY);
  assert.equal(call.headers["x-tenant"], "test-tenant");
});

test("only the public API is reachable through /api", async () => {
  for (const pathname of ["/api/auth/login", "/api/companies/1", "/api/admin/orders", "/api", "/api/publicity"]) {
    const answer = await get(pathname);
    assert.equal(answer.status, 404, pathname);
  }
  assert.equal(seen.length, 0);
});

test("an anonymous catalogue read is answered from what the server holds", async () => {
  await get("/api/public/storefront/content");
  const first = calls("/public/storefront/content").length;
  await get("/api/public/storefront/content");
  await get("/api/public/storefront/content");
  assert.equal(calls("/public/storefront/content").length, first);
});

test("a signed-in customer's call always goes to the API, with their token and their address", async () => {
  const headers = { Authorization: "Bearer customer-token" };
  await get("/api/public/customers/me", { headers });
  await get("/api/public/customers/me", { headers });
  const mine = calls("/public/customers/me");
  assert.equal(mine.length, 2);
  assert.equal(mine[0].headers.authorization, "Bearer customer-token");
  assert.ok(mine[0].headers["x-forwarded-for"], "the visitor's address is passed on");
  // Even a shareable path is not answered from what is held once a token is attached...
  await get("/api/public/products?page=1&per_page=100");
  const held = calls("/public/products").length;
  await get("/api/public/products?page=1&per_page=100", { headers });
  assert.equal(calls("/public/products").length, held + 1);
  // ...and what a signed-in customer was told is not kept for the next visitor.
  await get("/api/public/products?page=2&per_page=100", { headers });
  const asked = calls("/public/products").length;
  await get("/api/public/products?page=2&per_page=100");
  assert.equal(calls("/public/products").length, asked + 1);
});

/** The Set-Cookie lines of an answer, by cookie name. */
function setCookies(answer) {
  // node:http's list of them arrives here joined by commas, as one header.
  const lines = String(answer.headers.get("set-cookie") || "").split(/,\s*(?=vx_)/).filter(Boolean);
  return Object.fromEntries(lines.map((line) => [line.split("=")[0], line]));
}

const OWN_PAGE = { Origin: `https://${KIZAZI}`, "Content-Type": "application/json" };

test("signing in keeps the tokens in cookies the page cannot read, and never sends them to the page", async () => {
  const answer = await get("/api/public/customers/login", { method: "POST", headers: OWN_PAGE, body: JSON.stringify({ email: "w@example.com", password: "right-password" }) });
  assert.equal(answer.status, 200);
  const body = await answer.json();
  assert.equal(body.customer.full_name, "Wanjiku M");
  assert.equal(body.signed_in, true);
  assert.ok(!JSON.stringify(body).includes("token-one"), "no token reaches the page");
  const cookies = setCookies(answer);
  assert.match(cookies.vx_at, /^vx_at=access-token-one; Path=\/api; Max-Age=\d+; SameSite=Lax; HttpOnly; Secure$/);
  assert.match(cookies.vx_rt, /^vx_rt=refresh-token-one; Path=\/api; Max-Age=2592000; SameSite=Lax; HttpOnly; Secure$/);
  // The page may know someone is signed in, never as whom.
  assert.match(cookies.vx_in, /^vx_in=1; Path=\/; Max-Age=2592000; SameSite=Lax; Secure$/);
});

test("a wrong password sets nothing", async () => {
  const answer = await get("/api/public/customers/login", { method: "POST", headers: OWN_PAGE, body: JSON.stringify({ email: "w@example.com", password: "nope" }) });
  assert.equal(answer.status, 401);
  assert.deepEqual(setCookies(answer), {});
});

test("a call with the sign-in cookie reaches RegEx as the customer's own", async () => {
  await get("/api/public/customers/me", { headers: { Cookie: "vx_at=access-token-one; vx_rt=refresh-token-one; vx_in=1" } });
  const last = calls("/public/customers/me").at(-1);
  assert.equal(last.headers.authorization, "Bearer access-token-one");
  // A catalogue read with it is the customer's too, and is not answered from what is held.
  await get("/api/public/products?page=3&per_page=100");
  const held = calls("/public/products").length;
  await get("/api/public/products?page=3&per_page=100", { headers: { Cookie: "vx_at=access-token-one" } });
  assert.equal(calls("/public/products").length, held + 1);
  assert.equal(calls("/public/products").at(-1).headers.authorization, "Bearer access-token-one");
});

test("an access token that has run out is renewed with the refresh token, and the call made again", async () => {
  const answer = await get("/api/public/customers/me", { headers: { Cookie: "vx_at=access-token-expired; vx_rt=refresh-token-one" } });
  assert.equal(answer.status, 200);
  const mine = calls("/public/customers/me").slice(-2).map((entry) => entry.headers.authorization);
  assert.deepEqual(mine, ["Bearer access-token-expired", "Bearer access-token-two"]);
  assert.match(setCookies(answer).vx_at, /^vx_at=access-token-two;/);
  assert.match(setCookies(answer).vx_rt, /^vx_rt=refresh-token-two;/);
});

test("with only the refresh cookie left, a new access token is fetched first", async () => {
  const answer = await get("/api/public/customers/me", { headers: { Cookie: "vx_rt=refresh-token-one" } });
  assert.equal(answer.status, 200);
  assert.equal(calls("/public/customers/me").at(-1).headers.authorization, "Bearer access-token-two");
  assert.match(setCookies(answer).vx_at, /^vx_at=access-token-two;/);
});

test("a refresh token RegEx refuses ends the session here as well", async () => {
  const answer = await get("/api/public/customers/me", { headers: { Cookie: "vx_rt=refresh-token-revoked" } });
  assert.equal(answer.status, 401, "asked unsigned, RegEx refuses");
  const cookies = setCookies(answer);
  assert.match(cookies.vx_at, /Max-Age=0/);
  assert.match(cookies.vx_rt, /Max-Age=0/);
  assert.match(cookies.vx_in, /Max-Age=0/);
});

test("signing out revokes the refresh token at RegEx and clears the cookies", async () => {
  const answer = await get("/api/public/customers/logout", { method: "POST", headers: { ...OWN_PAGE, Cookie: "vx_at=access-token-one; vx_rt=refresh-token-one; vx_in=1" }, body: "{}" });
  assert.equal(answer.status, 200);
  assert.equal(calls("/public/customers/logout").at(-1).headers.authorization, "Bearer refresh-token-one");
  assert.match(setCookies(answer).vx_rt, /^vx_rt=; .*Max-Age=0/);
});

test("another site's page cannot use a customer's sign-in, nor sign anyone in", async () => {
  const before = seen.length;
  const elsewhere = { Origin: "https://evil.example", "Content-Type": "application/json", Cookie: "vx_at=access-token-one; vx_rt=refresh-token-one" };
  const order = await get("/api/public/orders/checkout", { method: "POST", headers: elsewhere, body: "{}" });
  assert.equal(order.status, 403);
  const login = await get("/api/public/customers/login", { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: JSON.stringify({ email: "w@example.com", password: "right-password" }) });
  assert.equal(login.status, 403);
  const unsaid = await get("/api/public/orders/checkout", { method: "POST", headers: { "Content-Type": "application/json", Cookie: "vx_at=access-token-one" }, body: "{}" });
  assert.equal(unsaid.status, 403, "a call that says nothing of where it came from is not believed");
  assert.equal(seen.length, before, "none of them reached RegEx");
  // A guest's order, with no sign-in, goes through as before.
  const guest = await get("/api/public/orders/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(guest.status, 201);
});

test("the visitor's address is the hop nginx added last, not whatever a client wrote before it", async () => {
  await get("/api/public/customers/me", { headers: { Authorization: "Bearer t", "X-Forwarded-For": "203.0.113.9" } });
  const call = calls("/public/customers/me").at(-1);
  // The test connects from loopback, as nginx does, and nginx appends the
  // visitor's real address to the end of the header. So the end is what is
  // read: here there is one entry, and it is the one.
  assert.equal(call.headers["x-forwarded-for"], "203.0.113.9");
  // A client that writes its own entry first only pushes itself further from
  // the end; the address nginx added is still the one passed on.
  await get("/api/public/customers/me", { headers: { Authorization: "Bearer t", "X-Forwarded-For": "198.51.100.1, 203.0.113.77" } });
  assert.equal(calls("/public/customers/me").at(-1).headers["x-forwarded-for"], "203.0.113.77");
});

test("an order is passed through with its body and its status", async () => {
  const answer = await get("/api/public/orders/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customer_name: "A" }) });
  assert.equal(answer.status, 201);
  assert.deepEqual(await answer.json(), { tracking_number: "T-1" });
  const call = calls("/public/orders/checkout").at(-1);
  assert.equal(call.method, "POST");
  assert.equal(call.body, '{"customer_name":"A"}');
  assert.equal(answer.headers.get("cache-control"), "no-store");
});

test("a search the shelves could not answer is passed to RegEx's search-misses with the shop's key", async () => {
  const body = JSON.stringify({ term: "zinc drops", source: "search" });
  const answer = await get("/api/public/search-misses", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  assert.equal(answer.status, 202);
  assert.deepEqual(await answer.json(), { saved: true });
  assert.equal(answer.headers.get("cache-control"), "no-store");
  const call = calls("/public/search-misses").at(-1);
  assert.equal(call.method, "POST");
  assert.equal(call.body, body);
  assert.equal(call.headers["x-api-key"], API_KEY);
  // Sent on every time, never answered from what the server holds.
  await get("/api/public/search-misses", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  assert.equal(calls("/public/search-misses").length >= 2, true);
  // A small form: a large body is refused like the other forms.
  const large = await get("/api/public/search-misses", { method: "POST", headers: { "Content-Type": "application/json" }, body: "x".repeat(300 * 1024) });
  assert.equal(large.status, 413);
});

test("what is not a page answers 404, 400 or 405, and the server keeps running", async () => {
  assert.equal((await getPage("/faq")).status, 404);
  assert.equal((await get("/assets/missing.js")).status, 404);
  assert.equal((await get("/missing.png")).status, 404);
  assert.equal((await get("/product/%FF")).status, 400);
  assert.equal((await get("/a%00b")).status, 400);
  assert.equal((await get("/about", { method: "POST", body: "x" })).status, 405);
  assert.equal((await get("/webhooks/regex")).status, 405);
  // A path that tries to climb out of the site.
  const climbed = await get("/..%2f..%2fetc%2fpasswd");
  assert.ok([400, 404].includes(climbed.status));
  assert.equal((await get("/healthz")).status, 200);
});

test("files are sent compressed and cached by kind", async () => {
  const asset = await get("/assets/app.js", { headers: { "Accept-Encoding": "identity" } });
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get("cache-control"), "public, max-age=31536000, immutable");
  const page = await getPage("/about", { headers: { "Accept-Encoding": "br" } });
  assert.equal(page.headers.get("content-encoding"), "br");
  assert.equal(page.headers.get("vary"), "Accept-Encoding");
  assert.ok((await page.text()).includes("<h1"));
});

test("redirects are permanent and keep the query", async () => {
  const answer = await get("/shop?q=panadol");
  assert.equal(answer.status, 301);
  assert.equal(answer.headers.get("location"), "/products?q=panadol");
  assert.equal((await get("/collections")).headers.get("location"), "/products");
  // Without a host name: the visitor stays on the address they came by.
  const other = await get("/privacy-policy", { host: KIZAZI });
  assert.equal(other.status, 301);
  assert.equal(other.headers.get("location"), "/privacy");
});

test("robots.txt is the shop's own, names the sitemap of the address asked, and never fails", async () => {
  for (const host of [KIZAZI]) {
    const live = await get("/robots.txt", { host });
    assert.equal(live.status, 200);
    const text = await live.text();
    // RegEx names its one address; each pharmacy's crawlers are sent to their own sitemap.
    assert.ok(text.includes(`Sitemap: https://${host}/sitemap.xml`), text);
    assert.ok(!text.includes("shop.test"), text);
  }
  const asked = calls("/public/robots.txt").length;
  apiDown = true;
  // What was read a moment ago is still the shop's own, and is what is
  // served: the API is not asked again for every crawler that calls.
  const kept = await get("/robots.txt");
  assert.equal(kept.status, 200);
  assert.ok((await kept.text()).includes("Sitemap:"));
  assert.equal(calls("/public/robots.txt").length, asked);
  // With nothing held and the API away, the copy in the build is served.
  await flush();
  const fallback = await get("/robots.txt", { host: KIZAZI });
  assert.equal(fallback.status, 200);
  assert.ok((await fallback.text()).includes("fallback copy"));
  // A sitemap may fail; it says "come back later".
  const sitemap = await get("/sitemap.xml");
  assert.equal(sitemap.status, 503);
  assert.equal(sitemap.headers.get("retry-after"), "300");
});

test("the sitemap gains this storefront's own pages and loses the shelves it serves as noindex", async () => {
  const answer = await get("/sitemap.xml");
  assert.equal(answer.status, 200);
  assert.match(answer.headers.get("content-type"), /^application\/xml/);
  // Additions are written with the address the sitemap itself uses.
  const xml = await answer.text();
  assert.ok(xml.includes(`<loc>https://${KIZAZI}/products</loc>`));
  assert.ok(xml.includes(`<loc>https://${KIZAZI}/category/pain</loc>`));
  assert.ok(xml.includes(`<loc>https://${KIZAZI}/about</loc>`));
  // RegEx lists an empty category; this storefront serves it as noindex.
  assert.ok(!xml.includes("/category/empty"));
  // And it is kept: a second crawler does not send this server back to the API.
  const asked = calls("/public/sitemap.xml").length;
  assert.equal((await get("/sitemap.xml")).status, 200);
  assert.equal(calls("/public/sitemap.xml").length, asked);
});

test("a webhook with a bad signature is refused", async () => {
  assert.equal((await deliver("dashboard.product.updated", {}, { signature: "sha256=deadbeef" })).status, 401);
  assert.equal((await get("/webhooks/regex/health")).status, 200);
});

test("a signed webhook reaches an open page, without the payload, and refreshes what the server holds", async () => {
  await get("/api/public/storefront/content");
  const held = calls("/public/storefront/content").length;

  const stream = await openEventStream();
  assert.equal(stream.headers["content-type"], "text/event-stream");
  await stream.until(/: connected/);

  const answer = await deliver("dashboard.storefront.updated", { data: { section: "content", secret_detail: "customer phone 0700" } });
  assert.equal(answer.status, 200);
  const text = await stream.until(/data: .*\n/);
  stream.close();

  const message = JSON.parse(/data: (.*)/.exec(text)[1]);
  assert.deepEqual(message, { event: "dashboard.storefront.updated", kind: "storefront", section: "content" });
  assert.ok(!text.includes("0700"));

  // What was held is gone: the next read goes to the API.
  await get("/api/public/storefront/content");
  assert.equal(calls("/public/storefront/content").length, held + 1);
});

test("the same delivery twice is acknowledged once, and an event RegEx adds later is not refused", async () => {
  const first = await deliver("public.order.paid", { data: { order_id: 1 } }, { delivery: "same-id" });
  const second = await deliver("public.order.paid", { data: { order_id: 1 } }, { delivery: "same-id" });
  assert.deepEqual(await first.json(), { received: true });
  assert.deepEqual(await second.json(), { received: true, duplicate: true });
  assert.equal((await deliver("dashboard.promotion.created", {})).status, 200);
  assert.equal((await deliver("not an event", {})).status, 400);
});

test("when the API is down a page says 'later', and the app is still sent", async () => {
  apiDown = true;
  const answer = await getPage("/");
  assert.equal(answer.status, 503);
  assert.equal(answer.headers.get("retry-after"), "120");
  assert.ok((await answer.text()).includes("/assets/app.js"));
  // A product that exists is not reported missing because the API could not be asked;
  // a search engine would believe a 404.
  assert.equal((await getPage("/product/panadol-500mg")).status, 503);
  // An address that is no page of the shop is no page whether the API is up or not.
  assert.equal((await getPage("/faq")).status, 404);
  assert.equal((await get("/api/public/company")).status, 502);
});

test("a delivery sent again under a new id is still the same delivery", async () => {
  await get("/api/public/storefront/content");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const first = await deliver("dashboard.product.updated", {}, { id: "event-1", timestamp, delivery: "original" });
  assert.deepEqual(await first.json(), { received: true });
  await get("/api/public/storefront/content");
  const held = calls("/public/storefront/content").length;
  // The signature covers the time and the body, not the delivery id.
  const replay = await deliver("dashboard.product.updated", {}, { id: "event-1", timestamp, delivery: "copied" });
  assert.deepEqual(await replay.json(), { received: true, duplicate: true });
  // Nothing was thrown away because of it.
  await get("/api/public/storefront/content");
  assert.equal(calls("/public/storefront/content").length, held);
});

test("an oddly spelled request cannot replace the shop's products for everyone", async () => {
  const odd = await get("/api/public/products?page=1&per_page=100?&category_id=999");
  assert.equal((await odd.json()).products.length, 0);
  const normal = await get("/api/public/products?page=1&per_page=100");
  assert.equal((await normal.json()).products.length, 1);
  assert.equal(calls("/public/products").at(-1).search, "?page=1&per_page=100");
  const page = await getPage("/products");
  assert.ok((await page.text()).includes("<li>PANADOL 500MG</li>"));
});

test("a path that only begins like a public one is not sent on", async () => {
  for (const pathname of ["/api/public/..%2fauth%2flogin", "/api/public/..%2Fauth", "/api/public/%2e%2e/auth/login", "/api/public/x%5cy", "/api/public/%2e/x"]) {
    const answer = await get(pathname);
    assert.ok([400, 404].includes(answer.status), `${pathname} answered ${answer.status}`);
  }
  assert.equal(seen.filter((entry) => !entry.path.startsWith("/public/")).length, 0);
  assert.equal(seen.filter((entry) => /auth|%2f|%5c|\.\./i.test(entry.path)).length, 0);
});

test("the site's address is the one asked for, not one a visitor wrote into a header", async () => {
  const answer = await getPage("/about", { headers: { "X-Forwarded-Host": "elsewhere.example" } });
  assert.equal(answer.status, 200);
  assert.ok(!(await answer.text()).includes("elsewhere.example"));
  assert.ok(!calls("/public/company").some((entry) => String(entry.headers["x-forwarded-host"] || "").includes("elsewhere")));
});

test("a refusal from the API reaches the caller as a refusal, not as an outage", async () => {
  apiRefusing = true;
  const answer = await get("/api/public/company");
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "Invalid API key" });
  // A page still says "later": it cannot be written without the records.
  assert.equal((await getPage("/")).status, 503);
  apiRefusing = false;
  await flush();
  assert.equal((await get("/api/public/company")).status, 200);
});

test("the template is never sent as it is, under any spelling", async () => {
  for (const pathname of ["/index.html", "/%69ndex.html", "/INDEX.html"]) {
    const answer = await getPage(pathname);
    const html = await answer.text();
    assert.ok(!html.includes("<!-- app:html -->"), pathname);
    assert.ok(!html.includes("<!-- app:config -->"), pathname);
  }
});

test("no body may be large", async () => {
  const large = JSON.stringify({ note: "x".repeat(400 * 1024) });
  const headers = { "Content-Type": "application/json" };
  assert.equal((await get("/api/public/newsletter/subscribe", { method: "POST", headers, body: large })).status, 413);
  assert.equal(calls("/public/newsletter/subscribe").length, 0);
});

test("the event stream is for reading, and one visitor cannot hold every place", async () => {
  assert.equal((await get("/events", { method: "HEAD" })).status, 405);
  const streams = [];
  try {
    for (let index = 0; index < 8; index += 1) {
      const stream = await openEventStream();
      streams.push(stream);
      assert.equal(stream.status, 200);
    }
    const ninth = await get("/events");
    assert.equal(ninth.status, 503);
    assert.equal(ninth.headers.get("retry-after"), "60");
  } finally {
    for (const stream of streams) stream.close();
  }
  // The places come back when the pages close.
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const again = await openEventStream();
    again.close();
    if (again.status === 200) return;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert.fail("no place on the event stream was given back");
});

/* ------------------------------------------------------------------ */
/* Two addresses                                                       */
/* ------------------------------------------------------------------ */

test("the address is Kizazi: its brand, its title, its own links", async () => {
  const host = KIZAZI;
  const answer = await getPage("/", { host });
  assert.equal(answer.status, 200, host);
  const html = await answer.text();
  assert.equal(brandOf(html), "kizazi", host);
  // The title is the studio's own, not the company record's ("Test Pharmacy").
  const title = titleOf(html);
  assert.ok(title.includes("Kizazi"), title);
  assert.ok(html.includes('<meta property="og:site_name" content="Kizazi">'), host);
  assert.equal(canonicalOf(html), `https://${host}/`, host);
  // The app was asked to draw this brand, and the browser takes over as the same one.
  assert.ok(html.includes('data-fake-render="kizazi"'), host);
  const settings = settingsOf(html);
  assert.equal(settings.brandKey, "kizazi", host);
  assert.deepEqual(settings.sites, { kizazi: `https://${KIZAZI}` }, host);
  assert.ok(html.includes(`["${KIZAZI}"]`), host);
  assert.ok(!html.includes(API_KEY), host);
});

test("a Host header is read in lower case and without a trailing dot", async () => {
  for (const host of ["KIZAZI.TEST", "kizazi.test.", "Kizazi.Test"]) {
    const answer = await getPage("/", { host });
    assert.equal(answer.status, 200, host);
    assert.equal(brandOf(await answer.text()), "kizazi", host);
  }
});

test("an address that is not the shop's is sent to the first site, never served", async () => {
  for (const host of ["evil.example", "127.0.0.1:1", `${KIZAZI}.evil.example`, `x${KIZAZI}`, `${KIZAZI}/evil`, "[::1]:3000"]) {
    const answer = await getPage("/product/panadol-500mg?utm=1", { host });
    assert.equal(answer.status, 301, host);
    assert.equal(answer.headers.get("location"), `https://${KIZAZI}/product/panadol-500mg?utm=1`, host);
    assert.equal(answer.headers.get("cache-control"), "public, max-age=3600", host);
    assert.ok(!(await answer.text()).includes("<main"), host);
  }
  // A file is moved too, and so is a HEAD.
  assert.equal((await get("/assets/app.js", { host: "evil.example" })).status, 301);
  assert.equal((await get("/", { host: "evil.example", method: "HEAD" })).status, 301);
  // Nothing was read from the shop for any of them.
  assert.equal(seen.length, 0);
});

test("www goes to the bare address of its own site, keeping the path and the query", async () => {
  for (const [host, bare] of [[`www.${KIZAZI}`, KIZAZI], [`WWW.${KIZAZI.toUpperCase()}`, KIZAZI]]) {
    const answer = await getPage("/category/pain?page=2", { host });
    assert.equal(answer.status, 301, host);
    assert.equal(answer.headers.get("location"), `https://${bare}/category/pain?page=2`, host);
  }
  assert.equal(seen.length, 0);
});

test("a redirect cannot become a link to another site", async () => {
  // Request targets that, written after an address, would name another host.
  const targets = ["//evil.example/x", "///evil.example", "/.//evil.example", "/\\evil.example", "/\\\\evil.example/x", "/%2f%2fevil.example", "/@evil.example", "http://evil.example/x", "/?next=//evil.example"];
  for (const target of targets) {
    for (const host of ["evil.example", `www.${KIZAZI}`]) {
      const answer = await get(target, { host });
      assert.equal(answer.status, 301, `${host} ${target}`);
      const location = new URL(answer.headers.get("location"));
      const home = KIZAZI;
      assert.equal(location.origin, `https://${home}`, `${host} ${target}`);
      assert.equal(location.username + location.password, "", `${host} ${target}`);
      // Not even a path that reads as "//elsewhere" if it were ever written on its own.
      assert.ok(!location.pathname.startsWith("//"), `${host} ${target} -> ${location.pathname}`);
    }
  }
});

test("/api from an address that is not the shop's gets 421, not a redirect", async () => {
  for (const host of ["evil.example", `www.${KIZAZI}`]) {
    for (const pathname of ["/api/public/company", "/api/public/products?page=1", "/api"]) {
      const answer = await get(pathname, { host });
      assert.equal(answer.status, 421, `${host} ${pathname}`);
      assert.equal(answer.headers.get("location"), null);
      assert.equal(answer.headers.get("cache-control"), "no-store");
    }
    // Nor is a write moved anywhere: it is refused where it stands, and never sent on.
    for (const pathname of ["/api/public/orders/checkout", "/about"]) {
      const answer = await get(pathname, { host, method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      assert.equal(answer.status, 421, `${host} ${pathname}`);
    }
  }
  assert.equal(seen.length, 0);
});

test("health checks and webhooks are answered whatever the server is called", async () => {
  for (const host of ["evil.example", "127.0.0.1:3000", `www.${KIZAZI}`]) {
    assert.equal((await get("/healthz", { host })).status, 200, host);
    assert.equal((await get("/webhooks/regex/health", { host })).status, 200, host);
  }
  assert.equal((await deliver("dashboard.product.updated", {}, { host: "127.0.0.1:3000" })).status, 200);
});

test("what the server holds is kept for each address, and the API is told which one is asking", async () => {
  for (const host of [KIZAZI]) {
    await get("/api/public/company", { host });
    await get("/api/public/company", { host });
  }
  // One read: not repeated within the address.
  const company = calls("/public/company");
  assert.equal(company.length, 1);
  assert.deepEqual(company.map((entry) => entry.headers["x-forwarded-host"]).sort(), [KIZAZI]);
  assert.deepEqual([...new Set(company.map((entry) => entry.headers["x-forwarded-proto"]))], ["https"]);

  // A call that is not kept says so too: a customer's, and an order.
  for (const host of [KIZAZI]) {
    await get("/api/public/customers/me", { host, headers: { Authorization: "Bearer t" } });
    await get("/api/public/orders/checkout", { host, method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    for (const pathname of ["/public/customers/me", "/public/orders/checkout"]) {
      assert.equal(calls(pathname).at(-1).headers["x-forwarded-host"], host, `${host} ${pathname}`);
      assert.equal(calls(pathname).at(-1).headers["x-forwarded-proto"], "https", `${host} ${pathname}`);
    }
  }
});

test("a forged X-Forwarded-Host changes nothing", async () => {
  // Another address, and the other protocol, written into the request.
  const forged = { "X-Forwarded-Host": "elsewhere.example", "X-Forwarded-Proto": "http" };
  const answer = await getPage("/about", { headers: forged });
  assert.equal(answer.status, 200);
  const html = await answer.text();
  assert.equal(brandOf(html), "kizazi");
  assert.ok(titleOf(html).includes("Kizazi"));
  assert.equal(canonicalOf(html), `https://${KIZAZI}/about`);
  assert.deepEqual([...new Set(calls("/public/company").map((entry) => entry.headers["x-forwarded-host"]))], [KIZAZI]);

  // Sent to an address that is not the shop's, it does not make it one.
  const stranger = await getPage("/about", { host: "evil.example", headers: forged });
  assert.equal(stranger.status, 301);
  assert.equal(stranger.headers.get("location"), `https://${KIZAZI}/about`);
  assert.equal((await get("/api/public/company", { host: "evil.example", headers: forged })).status, 421);

  // Nor does it move a sitemap onto the address it names.
  const sitemap = await (await get("/sitemap.xml", { headers: { "X-Forwarded-Host": "elsewhere.example" } })).text();
  assert.ok(sitemap.includes(`<loc>https://${KIZAZI}/products</loc>`));
  assert.ok(!sitemap.includes("elsewhere.example"));
});

test("?brand= does not change the brand of an address", async () => {
  const answer = await getPage("/?brand=anaya");
  assert.equal(brandOf(await answer.text()), "kizazi");
});

test("the sitemap names only the address asked", async () => {
  const sitemaps = {};
  for (const host of [KIZAZI]) {
    const answer = await get("/sitemap.xml", { host });
    assert.equal(answer.status, 200, host);
    sitemaps[host] = await answer.text();
  }
  for (const [host, xml] of Object.entries(sitemaps)) {
    const locations = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
    // Every address in it is on the one asked, whether RegEx wrote it or the storefront added it...
    for (const location of locations.filter((value) => !value.includes("cdn.example"))) {
      assert.ok(location === `https://${host}` || location.startsWith(`https://${host}/`), `${host} lists ${location}`);
    }
    // ...and both kinds are there.
    assert.ok(locations.includes(`https://${host}`), host);
    assert.ok(locations.includes(`https://${host}/product/panadol-500mg`), host);
    assert.ok(locations.includes(`https://${host}/products`), host);
    assert.ok(!xml.includes("shop.test"), host);
    // The shelf RegEx lists and this storefront serves as noindex is dropped on both.
    assert.ok(!xml.includes("/category/empty"), host);
    // A picture lives elsewhere and is left where it is.
    assert.ok(xml.includes("<image:loc>https://cdn.example/panadol.jpg</image:loc>"), host);
  }
  // Each address asked RegEx as itself.
  assert.deepEqual(calls("/public/sitemap.xml").map((entry) => entry.headers["x-forwarded-host"]).sort(), [KIZAZI]);
});

test("feeds name the address asked, and keep what the API said about them", async () => {
  for (const host of [KIZAZI]) {
    const merchant = await get("/feeds/google-merchant.xml", { host });
    assert.equal(merchant.status, 200, host);
    assert.match(merchant.headers.get("content-type"), /^application\/xml/);
    assert.equal(merchant.headers.get("x-feed-items"), "1");
    assert.equal(merchant.headers.get("x-feed-skipped"), "no price: 2");
    const feed = await merchant.text();
    assert.ok(feed.includes(`<link>https://${host}</link>`), host);
    assert.ok(feed.includes(`<link>https://${host}/product/panadol-500mg</link>`), host);
    assert.ok(feed.includes(`<g:link>https://${host}/product/panadol-500mg</g:link>`), host);
    assert.ok(!feed.includes("shop.test"), host);
    // The picture is somebody else's address and stays so.
    assert.ok(feed.includes("<g:image_link>https://cdn.example/panadol.jpg</g:image_link>"), host);

    const blog = await get("/blog/feed.rss", { host });
    assert.equal(blog.status, 200, host);
    assert.match(blog.headers.get("content-type"), /^application\/rss\+xml/);
    const rss = await blog.text();
    assert.ok(rss.includes(`<link>https://${host}/blog/sleep</link>`), host);
    assert.ok(!rss.includes("shop.test"), host);
  }
});

test("the web manifest is Kizazi's own", async () => {
  const answer = await get("/site.webmanifest", { host: KIZAZI });
  assert.equal(answer.status, 200);
  assert.match(answer.headers.get("content-type"), /^application\/manifest\+json/);
  assert.equal(answer.headers.get("cache-control"), "public, max-age=3600");
  const manifest = await answer.json();
  const brand = BRANDS.kizazi;
  assert.ok(manifest.name.includes("Kizazi"), manifest.name);
  assert.equal(manifest.short_name, brand.shortName);
  assert.equal(manifest.theme_color, brand.themeColor);
  assert.deepEqual(
    manifest.icons.map((icon) => icon.src),
    ["/brands/kizazi/icon-192.png", "/brands/kizazi/icon-512.png"],
  );
  // And the page points at it.
  const html = await (await getPage("/", { host: KIZAZI })).text();
  assert.ok(html.includes('<link rel="manifest" href="/site.webmanifest">'));
  assert.ok(html.includes(`<meta name="theme-color" content="${brand.themeColor}">`));
  // Not the visitor's to choose either.
  const forged = await (await get("/site.webmanifest", { headers: { "X-Forwarded-Host": "elsewhere.example" } })).json();
  assert.equal(forged.short_name, brand.shortName);
  // An address that is not the shop's is sent on, not answered.
  assert.equal((await get("/site.webmanifest", { host: "evil.example" })).status, 301);
});

/* ------------------------------------------------------------------ */
/* With no SITES, as on a laptop                                       */
/* ------------------------------------------------------------------ */

test("with no address configured, only the first few host names are believed", async () => {
  const server = await laptop();
  const page = (host, pathname = "/about") => visit(server, pathname, { host, headers: { Accept: "text/html" } });
  // One is known already once it has been asked for: the address these tests call the server on.
  const first = `127.0.0.1:${server.port}`;
  assert.equal((await page(first)).status, 200);
  for (const host of ["one.test", "two.test", "three.test", "four.test", "five.test"]) {
    assert.equal((await page(host)).status, 200, host);
  }
  const refused = await page("seven.test");
  assert.equal(refused.status, 421);
  assert.ok(!(await refused.text()).includes("one.test"));
  assert.equal((await visit(server, "/api/public/company", { host: "seven.test" })).status, 421);
  // Those already known are still served, and as themselves.
  const known = await page("one.test");
  assert.equal(known.status, 200);
  const html = await known.text();
  assert.equal(canonicalOf(html), "http://one.test/about");
  // (The analytics snippet lists every address seen so far; the tags written for the page name only its own.)
  const head = /<!-- seo:start -->([\s\S]*?)<!-- seo:end -->/.exec(html)[1];
  assert.ok(head.includes("one.test"));
  assert.ok(!head.includes("two.test"));
  // A health check is answered whatever it calls the server.
  assert.equal((await visit(server, "/healthz", { host: "eight.test" })).status, 200);
  assert.equal((await page(first)).status, 200);
});

test("?brand= changes nothing when no addresses are configured", async () => {
  const server = await laptop();
  const first = `127.0.0.1:${server.port}`;
  const brandAt = async (search) => brandOf(await (await visit(server, `/${search}`, { host: first, headers: { Accept: "text/html" } })).text());
  assert.equal(await brandAt(""), "kizazi");
  assert.equal(await brandAt("?brand=anaya"), "kizazi");
  assert.equal(await brandAt("?brand=nope"), "kizazi");
});
