import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTrackingScript, snippetVersion, trackingElement } from "./tracking.mjs";

const options = { trackingId: "e95b119e-bff6-40d1-a3dc-be1b3666c936", tenant: "pallied", apiBase: "https://api.example.com/", siteHosts: ["www.shop.example", "shop.example"] };

test("the snippet is RegEx's version 3, filled in for the shop", () => {
  const script = buildTrackingScript(options);
  assert.equal(snippetVersion(), 3);
  assert.ok(script.includes('var TRACKING_ID = "e95b119e-bff6-40d1-a3dc-be1b3666c936";'));
  assert.ok(script.includes('var TENANT_KEY = "pallied";'));
  assert.ok(script.includes('var API_ENDPOINT = "https://api.example.com/api/track";'));
  assert.ok(script.includes('var SITE_HOSTS = ["shop.example"];'));
  assert.equal(/__[A-Z_]+__/.test(script), false);
  // It has to be valid JavaScript.
  assert.doesNotThrow(() => new Function(script));
});

test("what RegEx's own install check looks for is in the page", () => {
  const html = trackingElement(options);
  assert.ok(html.includes(options.trackingId));
  assert.ok(html.includes("/api/track"));
  assert.ok(html.includes("rx_session"));
  assert.equal(Number(/var VERSION = (\d+);/.exec(html)[1]), 3);
});

test("it is written inert, so nothing runs before the visitor allows statistics", () => {
  const html = trackingElement(options);
  assert.ok(html.startsWith('<script type="text/plain" id="rx-analytics" data-consent="statistics">'));
  assert.equal((html.match(/<\/script>/g) || []).length, 1);
});

test("a value cannot break out of the script", () => {
  const script = buildTrackingScript({ ...options, tenant: '</script><script>alert(1)//' });
  assert.ok(!script.includes("</script>"));
  assert.doesNotThrow(() => new Function(script));
});

test("with no tracking id there is nothing to write", () => {
  assert.equal(trackingElement({ ...options, trackingId: "" }), "");
  assert.equal(trackingElement({ ...options, apiBase: "" }), "");
});
