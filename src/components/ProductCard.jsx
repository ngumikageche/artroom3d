/**
 * One product as design v2's card: the picture with its badge and a round
 * add button, the brand (or shelf), the name, the price (with the former
 * price and a "-10%" badge while it is reduced), and where it is in stock:
 * "In stock: Ruiru & Juja", "In stock: Juja only", "Only 2 left, Juja"; for a
 * shop that counts stock for both pharmacies together, its word for the shop
 * as a whole. A prescription-only medicine shows no price and no add button:
 * "Prescription", and "Upload your prescription to order"; a product without
 * a price has no add button either, nor one the shop refuses to sell out of
 * stock (RegEx's stock setting). Receives
 * { product (a card), branches, onAdd(product), badge?: "best" | "new",
 * loading?: "lazy" | "eager", priority? }.
 */
import { useEffect, useRef, useState } from "react";
import { useShop } from "../app/shop.jsx";
import { buildContactLink } from "../shared/routes.mjs";
import Icon from "./Icon.jsx";

/** The reduction in whole percent, from the price and the former price, or 0. */
export function offerPercent(product) {
  const price = Number(product.price);
  const was = Number(String(product.wasText || "").replace(/[^\d.]/g, ""));
  if (!(price > 0) || !(was > price)) return 0;
  return Math.round(((was - price) / was) * 100);
}

/** Where the product is in stock, in v2's words: { text, tone } or null when the shop does not say. */
export function stockLine(product, branches = []) {
  const known = branches
    .map((branch) => ({ branch, entry: product.stock?.[branch.code] }))
    .filter(({ entry }) => entry && entry.state !== "unknown");
  if (!known.length) {
    const overall = product.overall;
    if (!overall || !["in", "low", "out"].includes(overall.state)) return null;
    return { text: overall.label, tone: overall.state === "in" ? "" : overall.state };
  }
  const have = known.filter(({ entry }) => entry.state === "in" || entry.state === "low");
  if (!have.length) return { text: "Out of stock", tone: "out" };
  if (have.length === 1) {
    const { branch, entry } = have[0];
    if (entry.state === "low") {
      const count = entry.quantity ?? (String(entry.label).match(/\d+/) || [""])[0];
      return {
        text: count ? `Only ${count} left, ${branch.town}` : `Running low, ${branch.town}`,
        tone: "low",
      };
    }
    return known.length > 1
      ? { text: `In stock: ${branch.town} only`, tone: "one" }
      : { text: `In stock: ${branch.town}`, tone: "" };
  }
  return { text: `In stock: ${have.map(({ branch }) => branch.town).join(" & ")}`, tone: "" };
}

export default function ProductCard({
  product,
  branches = [],
  onAdd,
  badge = null,
  loading = "lazy",
  priority = false,
}) {
  const shop = useShop();
  const [added, setAdded] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const prescription = Boolean(product.requiresPrescription);
  const off = prescription ? 0 : offerPercent(product);
  const label = product.brandName || product.category?.name || "";
  const stock = prescription ? null : stockLine(product, branches);
  const image = product.image;

  function add() {
    onAdd?.(product);
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 900);
  }

  let mark = null;
  if (prescription) {
    mark = (
      <span className="badge b-rx">
        <Icon name="rx-sign" />
        Prescription
      </span>
    );
  } else if (off) {
    mark = <span className="badge b-off">−{off}%</span>;
  } else if (badge === "best") {
    mark = (
      <span className="badge b-best">
        <Icon name="star" />
        Best seller
      </span>
    );
  } else if (badge === "new") {
    mark = <span className="badge b-new">New</span>;
  }

  return (
    <article className="pc">
      <div className="pc-media">
        <a
          className={image?.photo === false ? "pc-img is-pictogram" : "pc-img"}
          href={product.href}
          tabIndex={-1}
          aria-hidden="true"
        >
          {image ? (
            <img
              src={image.src}
              width={image.width}
              height={image.height}
              alt=""
              loading={loading}
              fetchPriority={priority ? "high" : undefined}
              decoding="async"
            />
          ) : null}
        </a>
        {mark}
        {prescription ? (
          <a
            className="pc-rx"
            href={buildContactLink()}
          >
            Ask<span className="sr-only"> about {product.name}</span>
          </a>
        ) : product.priceText && shop.canAdd(product) ? (
          <button
            type="button"
            className={added ? "pc-add done" : "pc-add"}
            onClick={add}
            aria-label={`Add ${product.name} to your cart`}
          >
            <Icon name={added ? "check" : "plus"} />
          </button>
        ) : null}
      </div>
      <div className="pc-body">
        {label ? <p className="pc-brand">{label}</p> : null}
        <h3 className="pc-name">
          <a href={product.href}>{product.name}</a>
        </h3>
        {!prescription && product.priceText ? (
          <p className="pc-price">
            <b className={off ? "sale" : undefined}>{product.priceText}</b>
            {product.wasText ? (
              <s>
                <span className="sr-only">was </span>
                {product.wasText}
              </s>
            ) : null}
          </p>
        ) : null}
        {!prescription && product.sellsPieces && product.piecePriceText ? (
          <p className="pc-piece">
            {product.piecePriceText} per {product.pieceLabel}
          </p>
        ) : null}
        {prescription ? <p className="pc-stock need-rx">Upload your prescription to order</p> : null}
        {stock ? <p className={stock.tone ? `pc-stock ${stock.tone}` : "pc-stock"}>{stock.text}</p> : null}
      </div>
    </article>
  );
}
