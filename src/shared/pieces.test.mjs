import assert from "node:assert/strict";
import { test } from "node:test";
import { cardFrom } from "./cards.mjs";
import { productView } from "./catalog.mjs";
import {
  addLine,
  basketKey,
  cleanBasketLines,
  itemCount,
  lineTotal,
  lineWords,
  orderLineWords,
  packChoiceText,
  plural,
  productForLine,
  stockForUnit,
} from "./pieces.mjs";
import { soldOutAt, stockByBranch } from "./stock.mjs";

const raw = {
  id: 7,
  name: "Panadol Extra, 10 tablets",
  price: 80,
  pack_size: 10,
  sells_pieces: true,
  piece_label: "tablet",
  piece_price: 8,
  pieces_available: 407,
  open_pieces: 3,
  stock_quantity: 40,
  stock_by_store: [
    { store_id: 1, code: "tenara", in_stock: true, quantity: 40, pieces_available: 403, open_pieces: 3 },
    { store_id: 2, code: "anaya", in_stock: true, quantity: 0, pieces_available: 4, open_pieces: 4 },
  ],
};
const card = cardFrom(productView(raw));

test("a product that sells pieces says so on its card, with the piece price", () => {
  assert.equal(card.sellsPieces, true);
  assert.equal(card.packSize, 10);
  assert.equal(card.piecePrice, 8);
  assert.match(card.piecePriceText, /^KSh\u00a08$/);
  assert.equal(card.pieceLabel, "tablet");
});

test("pieces off, no pack size above 1, no piece price or a prescription: no pieces", () => {
  for (const change of [{ sells_pieces: false }, { pack_size: 1 }, { pack_size: null }, { piece_price: null }, { requires_prescription: true }]) {
    const other = cardFrom(productView({ ...raw, ...change }));
    assert.equal(other.sellsPieces, false);
    assert.equal(other.piecePrice, null);
  }
});

test("a pack is the default unit and the key joins product and unit", () => {
  assert.equal(basketKey(7), "7:pack");
  assert.equal(basketKey(7, "piece"), "7:piece");
  assert.equal(basketKey(7, "anything"), "7:pack");
});

test("lines saved before pieces existed read as packs, under the new key", () => {
  const saved = [{ product: card, quantity: 2 }];
  const lines = cleanBasketLines(JSON.parse(JSON.stringify(saved)));
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].key, lines[0].unit, lines[0].quantity], ["7:pack", "pack", 2]);
});

test("the same product may sit in the basket once per unit, and each line keeps its own count", () => {
  let lines = addLine([], card, 2, "pack");
  lines = addLine(lines, card, 5, "piece");
  lines = addLine(lines, card, 1, "piece");
  assert.deepEqual(lines.map((line) => [line.key, line.quantity]), [["7:pack", 2], ["7:piece", 6]]);
  const again = cleanBasketLines(JSON.parse(JSON.stringify(lines)));
  assert.deepEqual(again.map((line) => [line.key, line.quantity]), [["7:pack", 2], ["7:piece", 6]]);
});

test("the cap is per line, in the line's own unit", () => {
  const lines = cleanBasketLines([
    { product: card, quantity: 500, unit: "pack" },
    { product: card, quantity: 5000, unit: "piece" },
  ]);
  assert.equal(lines[0].quantity, 99);
  assert.equal(lines[1].quantity, 999);
});

test("a piece line for a product that does not sell pieces is not added or kept", () => {
  const whole = cardFrom(productView({ ...raw, sells_pieces: false }));
  assert.equal(addLine([], whole, 3, "piece").length, 0);
  assert.equal(cleanBasketLines([{ product: whole, quantity: 3, unit: "piece" }]).length, 0);
  assert.equal(addLine([], whole, 1, "pack").length, 1);
});

test("totals use the unit's own price", () => {
  const packs = addLine([], card, 2, "pack")[0];
  const pieces = addLine([], card, 5, "piece")[0];
  assert.equal(lineTotal(packs), 160);
  assert.equal(lineTotal(pieces), 40);
});

test("the cart counts each pack and a line of pieces once", () => {
  let lines = addLine([], card, 2, "pack");
  lines = addLine(lines, card, 30, "piece");
  assert.equal(itemCount(lines), 3);
});

test("labels are pluralised sensibly", () => {
  assert.equal(plural("tablet", 1), "tablet");
  assert.equal(plural("tablet", 3), "tablets");
  assert.equal(plural("sachet", 2), "sachets");
  assert.equal(plural("piece", 2), "pieces");
  assert.equal(plural("box", 2), "boxes");
  assert.equal(plural("pastry", 2), "pastries");
});

test("a line says how many in words", () => {
  const piece = { unit: "piece", quantity: 3, product: card };
  const pack = { unit: "pack", quantity: 2, product: card };
  assert.equal(lineWords(piece), "3 tablets");
  assert.equal(lineWords({ ...piece, quantity: 1 }), "1 tablet");
  assert.equal(lineWords(pack), "2 packs of 10");
  assert.equal(lineWords({ ...pack, quantity: 1 }), "1 pack of 10");
  const plain = cardFrom(productView({ id: 1, name: "Syrup", price: 300 }));
  assert.equal(lineWords({ unit: "pack", quantity: 2, product: plain }), "2");
  assert.equal(packChoiceText(card), "Pack of 10 tablets");
  assert.equal(packChoiceText({ ...card, packWord: "box" }), "Box of 10 tablets");
});

test("an order line RegEx sends back says its unit; an old one reads as packs", () => {
  assert.equal(orderLineWords({ unit: "piece", qty: 3, piece_label: "tablet", pack_size: 10 }), "3 tablets");
  assert.equal(orderLineWords({ unit: "pack", qty: 2, pack_size: 10 }), "2 packs of 10");
  assert.equal(orderLineWords({ qty: 2 }), "× 2");
  assert.equal(orderLineWords({ quantity: 1 }), "× 1");
});

test("stock per branch is read in packs and in pieces; no figure for pieces reads from the packs", () => {
  const branches = [{ id: 1, code: "tenara" }, { id: 2, code: "anaya" }];
  const stock = stockByBranch(raw, branches);
  assert.equal(stock.tenara.state, "in");
  assert.equal(stock.tenara.pieces.label, "403 tablets in stock");
  assert.equal(stock.anaya.state, "out");
  assert.equal(stock.anaya.pieces.state, "low");
  assert.equal(stock.anaya.pieces.label, "Only 4 tablets left");
  assert.equal(stockForUnit(stock, "piece").anaya.state, "low");
  assert.equal(stockForUnit(stock, "pack").anaya.state, "out");
  const silent = stockByBranch({ ...raw, stock_by_store: [{ store_id: 1, code: "tenara", in_stock: true, quantity: 40, pieces_available: null }] }, branches);
  assert.equal(silent.tenara.pieces.state, "in");
  assert.equal(silent.tenara.pieces.label, "In stock");
  assert.equal(silent.anaya.pieces.state, "unknown");
});

test("a pharmacy holding only an opened pack has tablets to sell, not packs", () => {
  // Found on the real backend: the line said "Only 4 left" while the pharmacy said the item was only in the other town.
  const branches = [{ id: 1, code: "tenara", town: "Ruiru" }, { id: 2, code: "anaya", town: "Juja" }];
  const product = cardFrom({ ...productView(raw), stock: stockByBranch(raw, branches) });
  assert.equal(soldOutAt(productForLine({ product, unit: "piece" }), "anaya"), false);
  assert.equal(soldOutAt(productForLine({ product, unit: "pack" }), "anaya"), true);
  assert.equal(soldOutAt(productForLine({ product, unit: "pack" }), "tenara"), false);
});

test("a shop that shows only in or out of stock says it for pieces, so loose tablets are offered with no whole pack left", () => {
  const branches = [{ id: 1, code: "tenara" }, { id: 2, code: "anaya" }];
  const availability = {
    ...raw,
    stock_quantity: undefined,
    pieces_available: null,
    open_pieces: null,
    pieces_in_stock: true,
    stock_by_store: [
      { store_id: 1, code: "tenara", in_stock: true, pieces_in_stock: true },
      { store_id: 2, code: "anaya", in_stock: false, pieces_in_stock: true },
    ],
  };
  const stock = stockByBranch(availability, branches);
  assert.equal(stock.anaya.state, "out");
  assert.deepEqual([stock.anaya.pieces.state, stock.anaya.pieces.label], ["in", "In stock"]);
  assert.equal(stockForUnit(stock, "piece").anaya.state, "in");
  const gone = stockByBranch({ ...availability, stock_by_store: [{ store_id: 2, code: "anaya", in_stock: false, pieces_in_stock: false }] }, branches);
  assert.equal(gone.anaya.pieces.state, "out");
});

test("the shop-wide figure is given in tablets for a line of tablets", () => {
  // A shop whose stock is one figure for both pharmacies: no whole pack left, seven loose tablets.
  const product = cardFrom(productView({ ...raw, in_stock: false, stock_quantity: 0, pieces_available: 7, open_pieces: 7, stock_by_store: undefined }));
  assert.equal(product.overall.state, "out");
  assert.deepEqual(product.overallPieces, { state: "in", label: "7 tablets in stock" });
  assert.equal(productForLine({ product, unit: "piece", quantity: 3 }).overall.label, "7 tablets in stock");
  assert.equal(productForLine({ product, unit: "pack", quantity: 1 }).overall.state, "out");
  const flagOnly = cardFrom(productView({ ...raw, in_stock: false, stock_quantity: undefined, pieces_available: null, pieces_in_stock: true, stock_by_store: undefined }));
  assert.deepEqual(flagOnly.overallPieces, { state: "in", label: "In stock" });
  // A basket saved before there was a figure in tablets reads the packs, as it did.
  const { overallPieces, ...saved } = product;
  assert.equal(productForLine({ product: saved, unit: "piece", quantity: 3 }).overall.state, "out");
});
