import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { browserMessage, eventChangesPages, eventKind, isFreshTimestamp, readOrderReference, readWebhookEvent, verifyRegexSignature } from "./regexWebhook.mjs";

const secret = "whsec_test";
const sign = (timestamp, body) => `sha256=${createHmac("sha256", secret).update(`${timestamp}.`).update(body).digest("hex")}`;

test("a correctly signed delivery is accepted and a tampered one is not", () => {
  const body = Buffer.from(JSON.stringify({ type: "dashboard.product.updated" }));
  const timestamp = "1784376000";
  const signature = sign(timestamp, body);
  assert.equal(verifyRegexSignature({ secret, timestamp, rawBody: body, signature }), true);
  assert.equal(verifyRegexSignature({ secret, timestamp, rawBody: Buffer.from("{}"), signature }), false);
  assert.equal(verifyRegexSignature({ secret, timestamp: "1784376001", rawBody: body, signature }), false);
  assert.equal(verifyRegexSignature({ secret: "other", timestamp, rawBody: body, signature }), false);
  assert.equal(verifyRegexSignature({ secret, timestamp, rawBody: body, signature: "sha256=00" }), false);
  assert.equal(verifyRegexSignature({ secret: "", timestamp, rawBody: body, signature }), false);
  assert.equal(verifyRegexSignature({ secret, timestamp, rawBody: body.toString(), signature }), false);
});

test("an old delivery cannot be replayed", () => {
  const now = 1_784_376_000_000;
  assert.equal(isFreshTimestamp("1784376000", now), true);
  assert.equal(isFreshTimestamp("1784375800", now), true);
  assert.equal(isFreshTimestamp("1784375000", now), false);
  assert.equal(isFreshTimestamp("not-a-number", now), false);
  assert.equal(isFreshTimestamp("", now), false);
});

test("every event RegEx sends is understood", () => {
  assert.equal(eventKind("public.order.paid"), "order");
  assert.equal(eventKind("dashboard.product.updated"), "catalogue");
  assert.equal(eventKind("dashboard.stock.updated"), "catalogue");
  assert.equal(eventKind("dashboard.review.approved"), "catalogue");
  assert.equal(eventKind("dashboard.storefront.updated"), "storefront");
  assert.equal(eventKind("dashboard.carousel.updated"), "carousel");
  assert.equal(eventKind("dashboard.store.updated"), "stores");
  assert.equal(eventKind("dashboard.webhook.test"), "test");
  assert.equal(eventKind("dashboard.public_api_key.created"), "ignored");
});

test("an event added to RegEx later is accepted, and anything else is not an event", () => {
  assert.equal(eventKind("dashboard.promotion.created"), "unknown");
  assert.equal(eventKind("something"), "");
  assert.equal(eventKind("DROP TABLE"), "");
  assert.equal(eventKind(""), "");
});

test("which events put the built pages out of date", () => {
  assert.equal(eventChangesPages("dashboard.product.updated"), true);
  assert.equal(eventChangesPages("dashboard.storefront.updated"), true);
  assert.equal(eventChangesPages("dashboard.promotion.created"), true);
  assert.equal(eventChangesPages("public.order.created"), false);
  assert.equal(eventChangesPages("dashboard.webhook.test"), false);
});

test("a browser is told what kind of thing changed and never the payload", () => {
  const order = browserMessage("public.order.created", { data: { customer_name: "Jane", customer_phone: "+254700000000", tracking_number: "PH-1" } });
  assert.deepEqual(order, { event: "public.order.created", kind: "order" });
  assert.deepEqual(browserMessage("dashboard.storefront.updated", { data: { section: "seo" } }), { event: "dashboard.storefront.updated", kind: "storefront", section: "seo" });
  // A section this storefront has not heard of is not passed on.
  assert.deepEqual(browserMessage("dashboard.storefront.updated", { data: { section: "<script>" } }), { event: "dashboard.storefront.updated", kind: "storefront" });
});

test("event name and order reference are read from header or body", () => {
  assert.equal(readWebhookEvent({ type: "a.b.c" }, ""), "a.b.c");
  assert.equal(readWebhookEvent({ event: "a.b.c" }, "x.y.z"), "x.y.z");
  assert.equal(readOrderReference({ data: { tracking_number: "PH-1", id: 4 } }), "PH-1");
  assert.equal(readOrderReference({}), null);
});

test("a property of every object is not an event", () => {
  for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    assert.equal(eventKind(name), "", name);
  }
});
