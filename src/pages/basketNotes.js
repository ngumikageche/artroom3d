/**
 * What the cart and checkout say about each line's stock: at this address's
 * pharmacy when the shop counts stock that way; for the shop as a whole
 * otherwise, and then only when a line is short.
 */
import { stockLine } from "../shared/stock.mjs";

/** `{ text, state }` for one line; `state` is "in", "low", "out" or "". */
export function lineStock(product = {}, branches = [], collectAt = "") {
  const { text } = stockLine(product.stock || {}, branches, collectAt);
  if (text) return { text, state: product.stock?.[collectAt]?.state || "" };
  const overall = product.overall;
  if (overall && (overall.state === "low" || overall.state === "out")) {
    return { text: overall.label, state: overall.state };
  }
  return { text: "", state: "" };
}
