import assert from "node:assert/strict";
import test from "node:test";
import { availableAt, stockByBranch, stockLine, stockState } from "./stock.mjs";

const BRANCHES = [
  { id: 1, code: "tenara", town: "Ruiru" },
  { id: 2, code: "anaya", town: "Juja" },
];

test("a shop that keeps stock private shows nothing", () => {
  assert.deepEqual(stockState(undefined), { state: "unknown", label: "", quantity: null });
  assert.deepEqual(stockState({ store_id: 1 }), { state: "unknown", label: "", quantity: null });
  const stock = stockByBranch({ name: "Zinc" }, BRANCHES);
  assert.equal(stock.tenara.state, "unknown");
  assert.deepEqual(stockLine(stock, BRANCHES, "tenara"), { text: "", switchTo: null });
});

test("status only, and status with counts", () => {
  assert.deepEqual(stockState({ in_stock: true }), { state: "in", label: "In stock", quantity: null });
  assert.deepEqual(stockState({ in_stock: false }), { state: "out", label: "Out of stock", quantity: null });
  assert.deepEqual(stockState({ in_stock: true, quantity: 4 }), { state: "low", label: "Only 4 left", quantity: 4 });
  assert.deepEqual(stockState({ in_stock: true, quantity: 12 }), { state: "in", label: "In stock", quantity: 12 });
  // A count of nought is out, whatever the flag says.
  assert.equal(stockState({ in_stock: true, quantity: 0 }).state, "out");
});

test("entries are matched to branches by id, or by code", () => {
  const product = {
    stock_by_store: [
      { store_id: 2, in_stock: true, quantity: 3 },
      { code: "TENARA", in_stock: false },
    ],
  };
  const stock = stockByBranch(product, BRANCHES);
  assert.equal(stock.anaya.state, "low");
  assert.equal(stock.tenara.state, "out");
  assert.equal(availableAt(stock, "anaya"), true);
  assert.equal(availableAt(stock, "tenara"), false);
});

test("out at the chosen stop offers the other one when it has it", () => {
  const stock = stockByBranch({ stock_by_store: [{ store_id: 1, in_stock: false }, { store_id: 2, in_stock: true }] }, BRANCHES);
  assert.deepEqual(stockLine(stock, BRANCHES, "tenara"), { text: "Not at Ruiru today", switchTo: "anaya" });
  assert.deepEqual(stockLine(stock, BRANCHES, "anaya"), { text: "In stock at Juja", switchTo: null });
  const nowhere = stockByBranch({ stock_by_store: [{ store_id: 1, in_stock: false }, { store_id: 2, in_stock: false }] }, BRANCHES);
  assert.deepEqual(stockLine(nowhere, BRANCHES, "anaya"), { text: "Not at Juja today", switchTo: null });
});

test("an item is sold out at a pharmacy by its own count, or by the shop's when it keeps one count", async () => {
  const { soldOutAt } = await import("./stock.mjs");
  assert.equal(soldOutAt({ stock: { tenara: { state: "out" } }, overall: { state: "in" } }, "tenara"), true);
  assert.equal(soldOutAt({ stock: { tenara: { state: "low" } } }, "tenara"), false);
  assert.equal(soldOutAt({ stock: { tenara: { state: "unknown" } }, overall: { state: "out" } }, "tenara"), true);
  assert.equal(soldOutAt({ overall: { state: "out" } }, "anaya"), true);
  assert.equal(soldOutAt({}, "tenara"), false);
});
