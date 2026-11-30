/**
 * A product as the components draw it (docs/ui-contract.md, "Product view").
 *
 * catalog.mjs reads RegEx's payload into a full view of a product; this turns
 * that into the few things a card, the departure board or the cart need, with
 * the shop's rules applied once, here:
 *
 *   - a prescription-only medicine has no price shown and no "was" price, so
 *     no surface can promote one (Kenyan rules forbid advertising them);
 *   - a price is written "KSh 1,200" with a no-break space, so it never
 *     breaks across two lines;
 *   - a product with no photograph gets its form's pictogram, never a blank.
 */
import { formImage } from "./catalog.mjs";
import { buildProductLink } from "./routes.mjs";
import { pieceStockState } from "./stock.mjs";

const NBSP = "\u00a0";

/** "KSh 1,200" (no-break space), or "" for something that is not an amount. */
export function priceText(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return "";
  const hasCents = Math.round(value * 100) % 100 !== 0;
  const digits = value.toLocaleString("en-KE", { minimumFractionDigits: hasCents ? 2 : 0, maximumFractionDigits: 2 });
  return `KSh${NBSP}${digits}`;
}

/**
 * The lines' colours, for categories drawn as a transit map's lines (concept
 * B). A category keeps its colour wherever it is drawn: the colour is picked
 * by its id (or name), not by where it happens to sit in a list.
 */
export const LINE_COLOURS = ["#17572F", "#D7261E", "#1D4ED8", "#B45309", "#7C3AED", "#0F766E", "#BE185D", "#4D7C0F"];

export function lineColour(key) {
  const text = String(key ?? "");
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const number = Number(text);
  const index = Number.isInteger(number) && number > 0 ? number - 1 : hash;
  return LINE_COLOURS[index % LINE_COLOURS.length];
}

/** The pack line under a name: "500 mg · 20 TABS", or null. */
function packLine(view) {
  const parts = [view.strength, view.pack].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * The shop's stock as a whole, for a shop that does not keep it per branch
 * (its ERP sends one figure for both pharmacies): `{ state, label }` from the
 * product-level figure, "unknown" when the shop keeps stock private.
 */
export function overallStock(view = {}) {
  if (view.inStock === null || view.inStock === undefined) return { state: "unknown", label: "" };
  if (!view.inStock) return { state: "out", label: "Out of stock" };
  const quantity = Number(view.stockQuantity);
  if (Number.isFinite(quantity) && quantity > 0 && quantity <= 5) return { state: "low", label: `Only ${quantity} left` };
  return { state: "in", label: "In stock" };
}

/**
 * The same in single pieces, for a product that sells them: what a customer choosing tablets is told.
 * A shop that publishes quantities gives the tablets left, its opened packs included; one that shows
 * only in or out of stock says so for pieces; with neither it is read from the packs.
 */
export function overallPieces(view = {}) {
  const pack = overallStock(view);
  if (!view.sellsPieces) return pack;
  const { state, label } = pieceStockState(
    { pieces_available: view.piecesAvailable, pieces_in_stock: view.piecesInStock },
    pack,
    view.pieceLabel || "piece",
  );
  return { state, label };
}

export function cardFrom(view = {}) {
  const prescription = Boolean(view.requiresPrescription);
  const photo = view.image || "";
  return {
    id: view.id,
    slug: view.slug,
    href: buildProductLink(view),
    name: view.name,
    brandName: view.brand || null,
    // An artwork's line under its title: the artist is the brand, the medium its (sub)category.
    medium: view.subcategoryName || view.categoryName || null,
    dimensions: view.dimensions || null,
    packLabel: packLine(view),
    image: photo
      ? { src: photo, alt: view.name, width: 600, height: 600, photo: true }
      : { src: formImage(view.form), alt: "", width: 600, height: 600, photo: false },
    price: prescription ? null : view.price || null,
    priceText: prescription ? null : priceText(view.price) || null,
    wasText: prescription || !view.oldPrice ? null : priceText(view.oldPrice) || null,
    requiresPrescription: prescription,
    // Single pieces: a pack is what the card adds; these say what else is sold.
    packSize: view.packSize ?? null,
    packWord: view.packWord || "pack",
    sellsPieces: prescription ? false : Boolean(view.sellsPieces),
    pieceLabel: view.pieceLabel || "piece",
    piecePrice: prescription || !view.sellsPieces ? null : view.piecePrice ?? null,
    piecePriceText: prescription || !view.sellsPieces ? null : priceText(view.piecePrice) || null,
    categoryId: view.categoryId ?? null,
    // The card's line on the map: its category, coloured by lineColour().
    category: view.categoryName ? { name: view.categoryName, colour: lineColour(view.categoryId ?? view.categoryName) } : null,
    stock: view.stock || {},
    overall: overallStock(view),
    overallPieces: overallPieces(view),
  };
}
