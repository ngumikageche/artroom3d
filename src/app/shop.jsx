/**
 * What every page shares: the address's brand, the two pharmacies, the one
 * that serves this address, and the basket.
 *
 * The address decides the pharmacy: tenara. orders are Tenara's, anaya.
 * Anaya's (its stock, till and counter), with no choice to make. The basket
 * is kept in this browser for this address; RegEx prices it again at
 * checkout, so what is kept is what was chosen, never what it costs. When
 * the shop refuses orders for what it has none of (RegEx's stock setting),
 * an item out of stock here is never added.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { BRANDS, DEFAULT_BRAND, sisterOf } from "../shared/brands.mjs";
import { collectionBranch } from "../shared/branches.mjs";
import { priceText } from "../shared/cards.mjs";
import { addLine, cleanBasketLines, itemCount, lineTotal, MAX_PACKS, maxFor, productForLine, unitOf } from "../shared/pieces.mjs";
import { refusesOutOfStock } from "../shared/shop.mjs";
import { soldOutAt } from "../shared/stock.mjs";

const ShopContext = createContext(null);

const BASKET_KEY = "kizazi.basket.v1";

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private windows and full storage: the choice lasts for this page only.
  }
}

export function ShopProvider({ brandKey, shop, sites = {}, children }) {
  const brand = BRANDS[brandKey] || BRANDS[DEFAULT_BRAND];
  const branches = shop.branches;
  const [lines, setLines] = useState([]);
  const [basketOpen, setBasketOpen] = useState(false);

  // After the first paint: the basket kept in this browser.
  useEffect(() => {
    writeStorage("veronica.collect-at", null); // the pharmacy picker's old key; the address decides now
    try {
      setLines(cleanBasketLines(JSON.parse(readStorage(BASKET_KEY) || "[]")));
    } catch {
      setLines([]);
    }
  }, []);

  const collect = collectionBranch(branches, brand.key);
  const collectAt = collect ? collect.code : brand.key;
  const refuses = refusesOutOfStock(shop.checkoutConfig);
  // Whether this product (in this unit) may go in the basket: not when the shop refuses what it has none of here.
  const canAdd = useCallback(
    (product, unit = "pack") => !(refuses && soldOutAt(productForLine({ product, unit }), collectAt)),
    [refuses, collectAt],
  );

  const saveLines = useCallback((update) => {
    setLines((current) => {
      const next = cleanBasketLines(typeof update === "function" ? update(current) : update);
      writeStorage(BASKET_KEY, next.length ? JSON.stringify(next.map(({ product, quantity, unit }) => ({ product, quantity, unit }))) : null);
      return next;
    });
  }, []);

  // One pack by default; `unit` "piece" adds single pieces of a product that sells them.
  const addToBasket = useCallback(
    (product, quantity = 1, unit = "pack") => {
      if (!canAdd(product, unit)) return;
      saveLines((current) => addLine(current, product, quantity, unit));
    },
    [saveLines, canAdd],
  );

  const setQuantity = useCallback(
    (key, quantity) => {
      saveLines((current) =>
        quantity <= 0
          ? current.filter((line) => line.key !== key)
          : current.map((line) => (line.key === key ? { ...line, quantity: Math.min(quantity, maxFor(line.unit)) } : line)),
      );
    },
    [saveLines],
  );

  // A line the shop will not sell in pieces becomes whole packs: as many as hold the pieces.
  const switchToPack = useCallback(
    (key) => {
      saveLines((current) => {
        const line = current.find((item) => item.key === key);
        if (!line) return current;
        const packs = line.product.packSize > 1 ? Math.ceil(line.quantity / line.product.packSize) : 1;
        const rest = current.filter((item) => item !== line);
        const have = rest.find((item) => item.product.id === line.product.id && item.unit === "pack");
        if (have) return rest.map((item) => (item === have ? { ...item, quantity: Math.min(MAX_PACKS, Math.max(item.quantity, packs)) } : item));
        return current.map((item) =>
          item === line ? { ...item, key: `${line.product.id}:pack`, unit: "pack", quantity: Math.min(MAX_PACKS, packs) } : item,
        );
      });
    },
    [saveLines],
  );

  const removeLine = useCallback((key) => saveLines((current) => current.filter((line) => line.key !== key)), [saveLines]);
  const emptyBasket = useCallback(() => saveLines([]), [saveLines]);

  const basket = useMemo(() => {
    const priced = lines.map((line) => {
      const total = lineTotal(line);
      return { ...line, unit: unitOf(line.unit), lineTotal: total, lineTotalText: priceText(total) };
    });
    const total = priced.reduce((sum, line) => sum + line.lineTotal, 0);
    const count = itemCount(priced);
    return { lines: priced, count, total, totalText: total ? priceText(total) : "" };
  }, [lines]);

  const value = useMemo(
    () => ({
      brand,
      sister: sisterOf(brand.key),
      sites,
      branches,
      home: branches.find((branch) => branch.code === brand.key) || null,
      collect,
      collectAt,
      canAdd,
      facts: shop.facts,
      categories: shop.categories,
      content: shop.content,
      checkoutConfig: shop.checkoutConfig,
      // True when the shop publishes stock per pharmacy (RegEx sends
      // stock_by_store): the departure board and "Ready today" need it.
      keepsBranchStock: shop.keepsBranchStock,
      // True when something on the shop's first page is marked down: the "Offers" links.
      hasOffers: shop.hasOffers,
      basket,
      basketOpen,
      openBasket: () => setBasketOpen(true),
      closeBasket: () => setBasketOpen(false),
      addToBasket,
      setQuantity,
      switchToPack,
      removeLine,
      emptyBasket,
    }),
    [brand, sites, branches, collect, collectAt, canAdd, shop, basket, basketOpen, addToBasket, setQuantity, switchToPack, removeLine, emptyBasket],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  return useContext(ShopContext);
}
