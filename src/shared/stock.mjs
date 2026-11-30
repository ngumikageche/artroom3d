/**
 * Stock at each pharmacy, as a product card shows it.
 *
 * RegEx sends a product's stock per branch in `stock_by_store`, one entry per
 * branch that takes orders: `{ store_id, code, in_stock, quantity? }`. How
 * much it says follows the shop's own stock setting: nothing at all when the
 * shop keeps stock private, in or out when it shows a status, and the count
 * too when it shows quantities. The card says no more than that: a shop that
 * keeps its stock to itself gets no dots and no words, never a guess.
 */
import { toNumber } from "./catalog.mjs";
import { plural } from "./pieces.mjs";

/** At or below this many, a card says "Only 3 left" rather than "In stock". */
export const LOW_STOCK = 5;

const UNKNOWN = Object.freeze({ state: "unknown", label: "", quantity: null });

/** One branch's entry as the card draws it: { state, label, quantity }. */
export function stockState(entry) {
  if (!entry || typeof entry !== "object" || entry.in_stock === undefined) return UNKNOWN;
  const quantity = toNumber(entry.quantity);
  if (!entry.in_stock || (quantity !== null && quantity <= 0)) {
    return { state: "out", label: "Out of stock", quantity: quantity === null ? null : 0 };
  }
  if (quantity !== null && quantity <= LOW_STOCK) {
    return { state: "low", label: `Only ${quantity} left`, quantity };
  }
  return { state: "in", label: "In stock", quantity };
}

/**
 * The same entry counted in single pieces. A shop that publishes quantities says how many pieces. One
 * that shows only whether a product is in stock says it for pieces too (`pieces_in_stock`), which is
 * what tells a customer there are loose tablets when the last whole pack has been opened. With neither,
 * pieces are read from the packs: a pack in stock means pieces in stock, with no count.
 */
export function pieceStockState(entry, pack, label = "piece") {
  if (pack.state === "unknown") return pack;
  const count = toNumber(entry?.pieces_available);
  if (count === null) {
    if (entry?.pieces_in_stock === true) return { state: "in", label: "In stock", quantity: null };
    if (entry?.pieces_in_stock === false) return { state: "out", label: "Out of stock", quantity: null };
    return pack;
  }
  const word = plural(label, count);
  if (count <= 0) return { state: "out", label: "Out of stock", quantity: 0 };
  if (count <= LOW_STOCK) return { state: "low", label: `Only ${count} ${word} left`, quantity: count };
  return { state: "in", label: `${count} ${word} in stock`, quantity: count };
}

/** `{ tenara: {...}, anaya: {...} }` for a product, one entry per branch drawn. */
export function stockByBranch(product = {}, branches = []) {
  const entries = Array.isArray(product.stock_by_store) ? product.stock_by_store : [];
  const result = {};
  for (const branch of branches) {
    const entry = entries.find(
      (item) => item && ((branch.id !== null && item.store_id === branch.id) || String(item.code || "").toLowerCase() === branch.code),
    );
    const pack = stockState(entry);
    // `pieces` is the same branch counted in single pieces; the pack figures stay whole packs.
    result[branch.code] = { ...pack, pieces: pieceStockState(entry, pack, product.piece_label || "piece") };
  }
  return result;
}

/** Whether a product can be collected at a branch, as far as the shop has said. */
export function availableAt(stock = {}, code = "") {
  const state = stock[code]?.state;
  return state === "in" || state === "low";
}

/**
 * What the card says under the price for the chosen pharmacy, and whether to
 * offer the other one: { text, switchTo }.
 */
export function stockLine(stock = {}, branches = [], collectAt = "") {
  const chosen = branches.find((branch) => branch.code === collectAt);
  if (!chosen) return { text: "", switchTo: null };
  const here = stock[chosen.code] || UNKNOWN;
  if (here.state === "unknown") return { text: "", switchTo: null };
  if (here.state === "in") return { text: `In stock at ${chosen.town}`, switchTo: null };
  if (here.state === "low") return { text: `Only ${here.quantity} left at ${chosen.town}`, switchTo: null };
  const other = branches.find((branch) => branch.code !== chosen.code && availableAt(stock, branch.code));
  return { text: `Not at ${chosen.town} today`, switchTo: other ? other.code : null };
}

/**
 * Whether the shop has said a product is out at this pharmacy: its own entry when the shop counts stock per
 * pharmacy, the shop-wide figure otherwise. A product the shop says nothing about is not out.
 */
export function soldOutAt(product = {}, code = "") {
  const here = product.stock?.[code]?.state;
  return (here && here !== "unknown" ? here : product.overall?.state) === "out";
}
