/**
 * Selling single pieces: the words and the basket rules, in plain functions.
 *
 * A pharmacy can sell a pack (10 tablets) whole, and for some products
 * single pieces too. A basket line is one product in one unit, "pack" (the
 * default, and what every line saved before pieces existed is) or "piece",
 * and the same product may sit in the basket once per unit. RegEx prices it
 * again at checkout; what is kept here is what was chosen.
 */

export const UNITS = ["pack", "piece"];
export const MAX_PACKS = 99;
export const MAX_PIECES = 999;
export const MAX_LINES = 60;

/** "tablet" for 1, "tablets" for the rest; "box" becomes "boxes", "pastille" "pastilles". */
export function plural(word, count = 2) {
  const text = String(word || "").trim();
  if (!text || Number(count) === 1) return text;
  if (/(s|x|z|ch|sh)$/i.test(text)) return `${text}es`;
  if (/[^aeiou]y$/i.test(text)) return `${text.slice(0, -1)}ies`;
  return `${text}s`;
}

export function unitOf(value) {
  return value === "piece" ? "piece" : "pack";
}

/** The key a basket line is kept under: the product and the unit. */
export function basketKey(productId, unit = "pack") {
  return `${productId}:${unitOf(unit)}`;
}

export function maxFor(unit) {
  return unitOf(unit) === "piece" ? MAX_PIECES : MAX_PACKS;
}

/** The price of one of the line's unit, as a number (0 when the card has none). */
export function unitPrice(product = {}, unit = "pack") {
  const price = unitOf(unit) === "piece" ? product.piecePrice : product.price;
  return Number(price) > 0 ? Number(price) : 0;
}

/** A basket as kept in the browser, read back: old lines without a unit are packs; bad ones are dropped. */
export function cleanBasketLines(value) {
  if (!Array.isArray(value)) return [];
  const merged = new Map();
  for (const line of value) {
    const product = line?.product;
    if (!product || product.id === undefined || product.requiresPrescription) continue;
    const unit = unitOf(line.unit);
    if (unit === "piece" && !(Number(product.piecePrice) > 0)) continue;
    const key = basketKey(product.id, unit);
    const quantity = Math.max(1, Math.min(maxFor(unit), Math.floor(Number(line.quantity) || 1)));
    const found = merged.get(key);
    if (found) found.quantity = Math.min(maxFor(unit), found.quantity + quantity);
    else merged.set(key, { key, unit, product, quantity });
  }
  return [...merged.values()].slice(0, MAX_LINES);
}

/** Adds to a basket (a list of lines), merging into the line of the same product and unit. */
export function addLine(lines, product, quantity = 1, unit = "pack") {
  const chosen = unitOf(unit);
  if (!product || product.requiresPrescription) return lines;
  if (chosen === "piece" ? !(product.sellsPieces && Number(product.piecePrice) > 0) : !product.priceText) return lines;
  const key = basketKey(product.id, chosen);
  const found = lines.find((line) => line.key === key);
  if (found) return lines.map((line) => (line === found ? { ...line, quantity: line.quantity + quantity } : line));
  return [...lines, { key, unit: chosen, product, quantity }];
}

/** A line's total, as a number. */
export function lineTotal(line) {
  return unitPrice(line.product, line.unit) * line.quantity;
}

/** What one pack is called ("pack", or Nextek's name for it, "box"). */
export function packWord(product = {}) {
  return String(product.packWord || "pack").toLowerCase();
}

/** "Pack of 10 tablets" (or "Box of 10 tablets"), for the choice on the product page. */
export function packChoiceText(product = {}) {
  const word = packWord(product);
  const name = word.charAt(0).toUpperCase() + word.slice(1);
  return product.packSize > 1
    ? `${name} of ${product.packSize} ${plural(product.pieceLabel || "piece", product.packSize)}`
    : name;
}

/**
 * What a line says about how many: "3 tablets", "2 packs of 10". A pack of a
 * product with no pack size says just the number, "2" (callers then fall
 * back to their own wording).
 */
export function lineWords({ unit = "pack", quantity = 1, product = {} } = {}) {
  const count = Number(quantity) || 1;
  if (unitOf(unit) === "piece") return `${count} ${plural(product.pieceLabel || "piece", count)}`;
  if (product.packSize > 1) return `${count} ${plural(packWord(product), count)} of ${product.packSize}`;
  return String(count);
}

/** The same for a line RegEx sends back on an order: { unit, qty|quantity, pack_size, piece_label }. */
export function orderLineWords(item = {}) {
  const count = Number(item.qty ?? item.quantity) || 1;
  if (item.unit === "piece") return `${count} ${plural(item.piece_label || "piece", count)}`;
  if (Number(item.pack_size) > 1) return `${count} ${plural("pack", count)} of ${Number(item.pack_size)}`;
  return `× ${count}`;
}

/** The line as the stock rows and stock notes read it: the product with its stock for the line's unit. */
export function stockForUnit(stock = {}, unit = "pack") {
  if (unitOf(unit) !== "piece") return stock;
  const result = {};
  for (const [code, entry] of Object.entries(stock)) result[code] = entry?.pieces || entry;
  return result;
}

export function productForLine(line) {
  const pieces = unitOf(line.unit) === "piece";
  return {
    ...line.product,
    stock: stockForUnit(line.product.stock, line.unit),
    // The shop-wide figure in the line's unit too; a basket saved before there was one reads the packs.
    overall: pieces ? line.product.overallPieces || line.product.overall : line.product.overall,
  };
}

/** How many items the cart badge and "3 items" say: each pack counts, and a line of pieces counts once. */
export function itemCount(lines = []) {
  return lines.reduce((sum, line) => sum + (unitOf(line.unit) === "piece" ? 1 : line.quantity), 0);
}
