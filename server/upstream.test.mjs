import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalPath, createUpstream, isShareable } from "./upstream.mjs";

function fakeApi(responder) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, headers: options.headers || {} });
    const answer = await responder(url, calls.length);
    const body = typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body ?? {});
    return new Response(body, { status: answer.status ?? 200, headers: { "content-type": "application/json" } });
  };
  return { calls, fetchImpl };
}

function make(responder, extra = {}) {
  let clock = 1_000_000;
  const api = fakeApi(responder);
  const upstream = createUpstream({ apiBase: "https://api.test", apiKey: "secret-key", tenant: "shop", cacheSeconds: 60, staleSeconds: 300, fetchImpl: api.fetchImpl, now: () => clock, keepWarm: false, ...extra });
  return { upstream, calls: api.calls, advance: (seconds) => { clock += seconds * 1000; } };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("the key, the tenant and the site's own address go with every call", async () => {
  const { upstream, calls } = make(() => ({ body: { ok: true } }));
  await upstream.getJson("/public/company", { origin: "https://shop.example" });
  assert.equal(calls[0].url, "https://api.test/public/company");
  assert.equal(calls[0].headers["X-API-Key"], "secret-key");
  assert.equal(calls[0].headers["X-Tenant"], "shop");
  assert.equal(calls[0].headers["X-Forwarded-Host"], "shop.example");
  assert.equal(calls[0].headers["X-Forwarded-Proto"], "https");
});

test("a fresh answer is reused, and the same request spelled another way finds it", async () => {
  const { upstream, calls } = make(() => ({ body: { n: 1 } }));
  await upstream.getJson("/public/products?page=1&per_page=100");
  await upstream.getJson("/public/products?per_page=100&page=1");
  await upstream.getRaw("/public/products?page=1&per_page=100");
  assert.equal(calls.length, 1);
  assert.equal(canonicalPath("/a?b=2&a=1"), "/a?a=1&b=2");
  assert.equal(canonicalPath("/a"), "/a");
});

test("requests already on their way are shared, not repeated", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { upstream, calls } = make(async () => { await gate; return { body: { n: 1 } }; });
  const both = Promise.all([upstream.getJson("/public/categories"), upstream.getJson("/public/categories")]);
  release();
  const [a, b] = await both;
  assert.equal(calls.length, 1);
  assert.deepEqual(a.data, b.data);
});

test("a stale answer is handed out at once while a new one is fetched behind it", async () => {
  let version = 0;
  const { upstream, calls, advance } = make(() => ({ body: { version: ++version } }));
  assert.equal((await upstream.getJson("/public/company")).data.version, 1);
  advance(90); // past fresh, inside stale
  assert.equal((await upstream.getJson("/public/company")).data.version, 1);
  await settle();
  assert.equal(calls.length, 2);
  assert.equal((await upstream.getJson("/public/company")).data.version, 2);
});

test("past the stale window nobody is handed the old answer", async () => {
  let version = 0;
  const { upstream, advance } = make(() => ({ body: { version: ++version } }));
  await upstream.getJson("/public/company");
  advance(60 + 300 + 1);
  assert.equal((await upstream.getJson("/public/company")).data.version, 2);
});

test("a failed refresh keeps serving what there was", async () => {
  let fail = false;
  const { upstream, advance } = make(() => (fail ? { status: 500 } : { body: { good: true } }));
  await upstream.getJson("/public/company");
  fail = true;
  advance(61);
  assert.deepEqual((await upstream.getJson("/public/company")).data, { good: true });
  await settle();
  // Still the good answer, well past the ordinary stale window.
  advance(20 * 60);
  assert.deepEqual((await upstream.getJson("/public/company")).data, { good: true });
});

test("not found is an answer; no answer is 'do not know'", async () => {
  const { upstream } = make((url) => (url.includes("missing") ? { status: 404 } : { status: 502 }));
  assert.equal((await upstream.getJson("/public/products/by-slug/missing")).status, 404);
  assert.equal((await upstream.getJson("/public/company")).status, 0);
  assert.equal(await upstream.read("/public/company", {}, "fallback"), "fallback");
});

test("a network failure is 'do not know', not a crash", async () => {
  const upstream = createUpstream({ apiBase: "https://api.test", fetchImpl: async () => { throw new Error("ECONNREFUSED"); }, keepWarm: false });
  const answer = await upstream.getJson("/public/company");
  assert.equal(answer.status, 0);
});

test("when the shop changes something, nothing kept is trusted", async () => {
  let version = 0;
  const { upstream } = make(() => ({ body: { version: ++version } }));
  await upstream.getJson("/public/company");
  upstream.invalidate();
  assert.equal(upstream.size(), 0);
  assert.equal((await upstream.getJson("/public/company")).data.version, 2);
});

test("an answer that set out before a change is not kept after it", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let version = 0;
  const { upstream } = make(async () => { const mine = ++version; if (mine === 1) await gate; return { body: { version: mine } }; });
  const first = upstream.getJson("/public/company");
  upstream.invalidate();
  release();
  assert.equal((await first).data.version, 1);
  // The old answer was handed to whoever was waiting, but not remembered.
  assert.equal((await upstream.getJson("/public/company")).data.version, 2);
});

test("answers for different sites are kept apart", async () => {
  const { upstream, calls } = make(() => ({ body: {} }));
  await upstream.getJson("/public/company", { origin: "https://a.example" });
  await upstream.getJson("/public/company", { origin: "https://b.example" });
  assert.equal(calls.length, 2);
});

test("only what is the same for every visitor may be shared", () => {
  for (const path of ["/public/products", "/public/products?page=2", "/public/products/by-slug/x", "/public/products/12", "/public/categories", "/public/company", "/public/storefront/content", "/public/storefront/holiday", "/public/seo/overrides", "/public/checkout/config", "/public/blogs/by-slug/a"]) {
    assert.equal(isShareable(path), true, path);
  }
  for (const path of [
    "/public/orders/PH-1",
    "/public/orders/checkout",
    "/public/customers/me",
    "/public/customers/orders",
    "/public/customers/refunds",
    "/public/products/12/stock",
    "/public/delivery/quote",
    "/public/prescriptions",
    "/public/payment-prompt",
    "/public/keys",
    "/public/some-new-endpoint",
    "/auth/login",
  ]) {
    assert.equal(isShareable(path), false, path);
  }
});

test("a request is kept under the address it was asked at, whatever came after a second question mark", async () => {
  // The key used to be made from the text up to a second "?", and the request
  // from all of it: this spelling stored its own (empty) answer as the shop's
  // first page of products.
  const { upstream, calls } = make((url) => ({ body: { products: url.includes("category_id") ? [] : [{ id: 1 }] } }));
  const odd = "/public/products?page=1&per_page=100?&category_id=999";
  await upstream.getRaw(odd);
  const normal = await upstream.getJson("/public/products?page=1&per_page=100");
  assert.equal(normal.data.products.length, 1);
  assert.equal(calls.length, 2);
  // And what goes to the API is the canonical spelling, the same as the key.
  assert.equal(calls[1].url, "https://api.test/public/products?page=1&per_page=100");
  assert.equal(canonicalPath(odd), "/public/products?category_id=999&page=1&per_page=100%3F");
  assert.equal(isShareable(odd), false);
});

test("only the parameters this storefront sends, with plain values, are shared", () => {
  const paths = encodeURIComponent("product:product,category:category,blog:blog,portfolio:");
  for (const path of [
    "/public/products?page=3&per_page=100",
    "/public/products?category_id=12&sort=price&direction=asc",
    `/public/products/by-slug/panadol?paths=${paths}`,
    "/public/images?product_id=7&per_page=20",
    "/public/prices?product_id=7",
    "/public/blogs?per_page=3",
  ]) {
    assert.equal(isShareable(path), true, path);
  }
  for (const path of [
    "/public/products?q=anything+at+all",
    "/public/products?page=1&page=2",
    "/public/products?page=one",
    "/public/products?per_page=100000000",
    "/public/products?brand=x",
    "/public/products?cachebuster=1",
    "/public/products/by-slug/panadol?paths=product:p",
    "/public/blogs?q=news",
    "/public/products?constructor=1",
  ]) {
    assert.equal(isShareable(path), false, path);
  }
});

test("a refusal from the API is kept apart from an outage, with what it said", async () => {
  const fetchImpl = async () => new Response('{"error":"Invalid API key"}', { status: 401, headers: { "content-type": "application/json", "retry-after": "30" } });
  const upstream = createUpstream({ apiBase: "https://api.test", fetchImpl, keepWarm: false });
  const raw = await upstream.getRaw("/public/company");
  assert.equal(raw.status, 0);
  assert.equal(raw.upstreamStatus, 401);
  assert.equal(raw.headers["retry-after"], "30");
  assert.ok(raw.body.toString().includes("Invalid API key"));
  // To a page, it is still "do not know".
  assert.equal((await upstream.getJson("/public/company")).status, 0);
});

test("a request made after a change is not handed an answer that set out before it", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let version = 0;
  const { upstream, calls } = make(async () => { const mine = ++version; if (mine === 1) await gate; return { body: { version: mine } }; });
  const before = upstream.getJson("/public/company");
  upstream.invalidate();
  const after = upstream.getJson("/public/company");
  release();
  assert.equal((await before).data.version, 1);
  assert.equal((await after).data.version, 2);
  assert.equal(calls.length, 2);
  // The one that was waited on last is the one remembered.
  assert.equal((await upstream.getJson("/public/company")).data.version, 2);
  assert.equal(calls.length, 2);
});

test("settings that are not numbers fall back instead of becoming NaN", async () => {
  const { upstream, calls, advance } = make(() => ({ body: {} }), { cacheSeconds: Number("soon"), staleSeconds: Number("x"), timeoutMs: Number("15s") });
  await upstream.getJson("/public/company");
  advance(30);
  await upstream.getJson("/public/company");
  assert.equal(calls.length, 1, "still fresh under the default lifetime");
});

// Campaigns start and end at midnight, with no webhook to say so.
test("the holiday answer is refreshed within five minutes even when the catalogue cache is longer", async () => {
  let version = 0;
  const { upstream, calls, advance } = make(() => ({ body: { campaign: { id: ++version } } }), { cacheSeconds: 900, staleSeconds: 900 });
  assert.equal((await upstream.getJson("/public/storefront/holiday")).data.campaign.id, 1);
  advance(299);
  assert.equal((await upstream.getJson("/public/storefront/holiday")).data.campaign.id, 1);
  advance(2);
  assert.equal((await upstream.getJson("/public/storefront/holiday")).data.campaign.id, 2);
  assert.equal(calls.length, 2);
});

test("the holiday answer is still handed out stale while it is under five minutes old", async () => {
  let version = 0;
  const { upstream, calls, advance } = make(() => ({ body: { campaign: { id: ++version } } }), { cacheSeconds: 90, staleSeconds: 600 });
  await upstream.getJson("/public/storefront/holiday");
  advance(100); // past fresh, inside five minutes: nobody waits
  assert.equal((await upstream.getJson("/public/storefront/holiday")).data.campaign.id, 1);
  await settle();
  assert.equal(calls.length, 2);
  assert.equal((await upstream.getJson("/public/storefront/holiday")).data.campaign.id, 2);
  // Past five minutes the old answer is not handed out, even though the
  // catalogue's stale window (90 + 600 seconds) would still allow it.
  advance(301);
  assert.equal((await upstream.getJson("/public/storefront/holiday")).data.campaign.id, 3);
});

test("an outage does not keep a holiday answer past five minutes", async () => {
  let fail = false;
  const { upstream, advance } = make(() => (fail ? { status: 500 } : { body: { campaign: { id: 1 } } }), { cacheSeconds: 90, staleSeconds: 600 });
  await upstream.getJson("/public/storefront/holiday");
  await upstream.getJson("/public/company");
  fail = true;
  advance(200);
  // Inside five minutes, a failed refresh keeps what there was...
  assert.equal((await upstream.getJson("/public/storefront/holiday")).status, 200);
  advance(120);
  // ...and past them it is no answer, while the shop's details are still served.
  assert.equal((await upstream.getJson("/public/storefront/holiday")).status, 0);
  assert.equal((await upstream.getJson("/public/company")).status, 200);
});
