import assert from "node:assert/strict";
import test from "node:test";
import { headingId, policyContents, readPolicy } from "./policyText.mjs";

test("plain paragraphs stay plain paragraphs", () => {
  const policy = readPolicy("We deliver in Ruiru and Juja.\n\nOrders before noon arrive the same day.");
  assert.equal(policy.updated, "");
  assert.deepEqual(policy.blocks, [
    { type: "paragraph", lines: ["We deliver in Ruiru and Juja."] },
    { type: "paragraph", lines: ["Orders before noon arrive the same day."] },
  ]);
  assert.deepEqual(policyContents(policy), []);
});

test("a single paragraph with no full stop is not taken for a title", () => {
  assert.deepEqual(readPolicy("Returns accepted within 7 days").blocks, [
    { type: "paragraph", lines: ["Returns accepted within 7 days"] },
  ]);
});

test("the date, headings without their numbers, lists and kept line breaks", () => {
  const policy = readPolicy(
    [
      "Last updated: 14 November 2026",
      "",
      "This policy explains what we collect.",
      "",
      "1. What we collect",
      "",
      "When you order:",
      "- your name",
      "- your phone number",
      "",
      "How to reach us",
      "Phone: 0745 807 314",
      "Email: shop@example.com",
      "",
      "Your rights",
      "",
      "• see what we hold",
      "* have it corrected",
    ].join("\n"),
  );
  assert.equal(policy.updated, "Last updated: 14 November 2026");
  assert.deepEqual(policy.blocks, [
    { type: "paragraph", lines: ["This policy explains what we collect."] },
    { type: "heading", text: "What we collect", id: "what-we-collect" },
    { type: "paragraph", lines: ["When you order:"] },
    { type: "list", items: ["your name", "your phone number"] },
    { type: "heading", text: "How to reach us", id: "how-to-reach-us" },
    { type: "paragraph", lines: ["Phone: 0745 807 314", "Email: shop@example.com"] },
    { type: "heading", text: "Your rights", id: "your-rights" },
    { type: "list", items: ["see what we hold", "have it corrected"] },
  ]);
  assert.deepEqual(
    policyContents(policy).map((heading) => heading.id),
    ["what-we-collect", "how-to-reach-us", "your-rights"],
  );
});

test("Windows line ends and stray spaces read the same", () => {
  const policy = readPolicy("Who we are\r\n\r\nWe are a pharmacy.  \r\n \r\nCookies\r\n\r\nSee the Cookies page.");
  assert.deepEqual(policy.blocks.map((block) => block.type), ["heading", "paragraph", "heading", "paragraph"]);
});

test("heading ids are unique and plain", () => {
  const taken = new Set();
  assert.equal(headingId("Who sees it?", taken), "who-sees-it");
  assert.equal(headingId("Who sees it", taken), "who-sees-it-2");
  assert.equal(headingId("!!!", taken), "section");
});
