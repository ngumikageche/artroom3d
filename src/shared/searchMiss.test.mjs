// Kizazi is one brand; the prescription-page link checks were removed with prescription uploads.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { branchView } from "./branches.mjs";
import { cleanTerm, forgetSentMisses, isReportable, missPanel, reportMiss, showsMissPanel, termKey, whatsappAsk } from "./searchMiss.mjs";

const full = branchView({
  code: "kizazi",
  name: "Kizazi",
  phone: "0745807314",
  whatsapp: "0745807314",
  opening_hours: { mon: [["08:00", "21:00"]], tue: [["08:00", "21:00"]], wed: [["08:00", "21:00"]], thu: [["08:00", "21:00"]], fri: [["08:00", "21:00"]], sat: [["08:00", "21:00"]], sun: [["08:00", "21:00"]] },
});
const bare = branchView({ code: "kizazi", name: "Kizazi" });

function memoryStore() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, value), size: () => map.size };
}

beforeEach(() => forgetSentMisses());

test("the panel shows on a search with no products, and on nothing else", () => {
  assert.equal(showsMissPanel({ query: "zinc drops", products: [] }), true);
  assert.equal(showsMissPanel({ query: "panadol", products: [{ id: 1 }] }), false);
  assert.equal(showsMissPanel({ query: "", products: [] }), false);
  assert.equal(showsMissPanel({ query: "   ", products: [] }), false);
  assert.equal(showsMissPanel({ query: "zinc", products: [], pageNumber: 3 }), false);
});

test("the panel says what was searched for, and hours only when published", () => {
  const panel = missPanel({ term: "  zinc   drops ", branch: full });
  assert.equal(panel.heading, "We could not find “zinc drops” on the shelf");
  assert.match(panel.hours, /^Kizazi is open every day, 8am to 9pm\.$/);
  assert.equal(missPanel({ term: "zinc", branch: bare }).hours, null);
});

test("buttons appear only where the phone and WhatsApp are published", () => {
  const all = missPanel({ term: "zinc", branch: full });
  assert.equal(all.telHref, "tel:+254745807314");
  assert.equal(all.whatsappHref, "https://wa.me/254745807314?text=Hello%2C%20do%20you%20have%20zinc%3F");
  const none = missPanel({ term: "zinc", branch: bare });
  assert.equal(none.telHref, null);
  assert.equal(none.whatsappHref, null);
  const phoneOnly = missPanel({ term: "zinc", branch: branchView({ code: "kizazi", phone: "0712345678" }) });
  assert.equal(phoneOnly.telHref, "tel:+254712345678");
  assert.equal(phoneOnly.whatsappHref, null);
  assert.equal(whatsappAsk(null, "zinc"), null);
});

test("terms are cleaned, and only a real word is reported", () => {
  assert.equal(cleanTerm(" a\tb\n c "), "a b c");
  assert.equal(termKey("Zinc  DROPS"), "zinc drops");
  assert.equal(isReportable("zinc"), true);
  assert.equal(isReportable("a"), false);
  assert.equal(isReportable("12345"), false);
  assert.equal(isReportable("?!"), false);
  assert.equal(isReportable("x".repeat(121)), false);
});

test("the save is sent once per term per session, whatever the spelling", async () => {
  const store = memoryStore();
  const sent = [];
  const send = async (path, body) => {
    sent.push({ path, body });
    return { ok: true, status: 202, data: { saved: true } };
  };
  assert.equal(await reportMiss("Zinc drops", { send, store }), true);
  assert.equal(await reportMiss("zinc  drops", { send, store }), false);
  forgetSentMisses(); // a new page load in the same session
  assert.equal(await reportMiss("ZINC DROPS", { send, store }), false);
  assert.equal(await reportMiss("vitamin k", { send, store }), true);
  assert.deepEqual(sent, [
    { path: "/public/search-misses", body: { term: "Zinc drops", source: "search" } },
    { path: "/public/search-misses", body: { term: "vitamin k", source: "search" } },
  ]);
});

test("a search with no word in it is not sent, and a failure is silent and not retried", async () => {
  const store = memoryStore();
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error("offline");
  };
  assert.equal(await reportMiss("123", { send: failing, store }), false);
  assert.equal(calls, 0);
  assert.equal(await reportMiss("zinc", { send: failing, store }), false);
  assert.equal(await reportMiss("zinc", { send: failing, store }), false);
  assert.equal(calls, 1);
  // Found nothing saved (the shop answered 200 found): no "we've let the pharmacy know".
  assert.equal(await reportMiss("panadol", { send: async () => ({ ok: true, status: 200, data: { saved: false, reason: "found" } }), store }), false);
});
