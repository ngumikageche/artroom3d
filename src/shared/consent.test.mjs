import assert from "node:assert/strict";
import test from "node:test";
import { CONSENT_KEY, parseConsent, serializeConsent, STATISTICS_KEYS } from "./consent.mjs";

test("no stored answer, or one that cannot be read, is no answer: the question is asked", () => {
  for (const raw of [null, undefined, "", "1", "yes", "{", "null", "[]", '{"statistics":"true"}', "{}"]) {
    assert.equal(parseConsent(raw), null, `read ${JSON.stringify(raw)}`);
  }
});

test("a yes and a no are read back as given, with their date", () => {
  const when = new Date("2026-11-14T18:00:00Z");
  assert.deepEqual(parseConsent(serializeConsent(true, when)), { statistics: true, decidedAt: "2026-11-14T18:00:00.000Z" });
  assert.deepEqual(parseConsent(serializeConsent(false, when)), { statistics: false, decidedAt: "2026-11-14T18:00:00.000Z" });
});

test("anything but true is stored as no", () => {
  for (const value of [0, "", null, undefined]) {
    assert.equal(parseConsent(serializeConsent(value)).statistics, false);
  }
});

test("the key is the shop's own, and the counter's keys are the ones the Cookies page names", () => {
  assert.equal(CONSENT_KEY, "veronica.consent.v1");
  assert.deepEqual(STATISTICS_KEYS, ["rx_visitor", "rx_session"]);
});
