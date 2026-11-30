// Kizazi is one brand; the second-address and ?brand= preview-switching tests were removed with the second pharmacy.
import assert from "node:assert/strict";
import test from "node:test";
import { parseSites, requestHost, resolveSite } from "./hosts.mjs";

const SITES = "kizazi=https://kizazi.test";

test("the listed address is served as Kizazi", () => {
  const sites = parseSites(SITES);
  assert.deepEqual(resolveSite({ sites, host: "kizazi.test" }), {
    kind: "serve",
    brand: "kizazi",
    origin: "https://kizazi.test",
  });
});

test("www goes to the listed address, keeping the path", () => {
  const sites = parseSites(SITES);
  assert.deepEqual(resolveSite({ sites, host: "www.kizazi.test", pathWithQuery: "/product/zinc?x=1" }), {
    kind: "redirect",
    location: "https://kizazi.test/product/zinc?x=1",
  });
});

test("an address that is not the shop's is sent to the first site, never served", () => {
  const sites = parseSites(SITES);
  for (const host of ["203.0.113.9", "evil.example", "", "kizazi.test.evil.example"]) {
    const answer = resolveSite({ sites, host, pathWithQuery: "/" });
    assert.equal(answer.kind, "redirect", host);
    assert.equal(answer.location, "https://kizazi.test/");
  }
});

test("a redirect can never be turned into a link to another site", () => {
  const sites = parseSites(SITES);
  for (const path of ["//evil.example/x", "/\\evil.example", "evil.example"]) {
    const { location } = resolveSite({ sites, host: "unknown", pathWithQuery: path });
    assert.ok(location.startsWith("https://kizazi.test/"), location);
    assert.ok(!location.slice("https://".length).includes("//"), location);
  }
});

test("with no sites configured, the default brand is served and ?brand= changes nothing", () => {
  assert.equal(resolveSite({ sites: [], host: "localhost:3300", previewBrand: "nope" }).brand, "kizazi");
  assert.equal(resolveSite({ sites: [], host: "localhost:3300", previewBrand: "anaya" }).brand, "kizazi");
});

test("the Host header is compared in lower case without a trailing dot", () => {
  assert.equal(requestHost({ host: "Kizazi.Test." }), "kizazi.test");
  assert.equal(requestHost({ host: "kizazi.localhost.:3300" }), "kizazi.localhost:3300");
  assert.equal(requestHost({}), "");
});

test("SITES is checked when the server starts", () => {
  assert.throws(() => parseSites("pharmacy=https://a.example"), /not one of/);
  assert.throws(() => parseSites("tenara=https://a.example"), /not one of/);
  assert.throws(() => parseSites("kizazi=https://a.example/shop"), /nothing after the host/);
  assert.throws(() => parseSites("kizazi=https://a.example kizazi=https://b.example"), /listed twice/);
  assert.deepEqual(parseSites("kizazi=http://kizazi.localhost:3300"), [
    { brand: "kizazi", origin: "http://kizazi.localhost:3300", host: "kizazi.localhost:3300" },
  ]);
  assert.deepEqual(parseSites(""), []);
});
