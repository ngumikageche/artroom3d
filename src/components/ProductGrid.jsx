/**
 * A row of product cards as design v2 lays them out: six across on a laptop
 * (four beside the skin care picture, five on the shop's own pages), three
 * on a tablet, and on a phone either two across or, as a `rail`, one row
 * that scrolls sideways. Receives { products (cards), branches, onAdd,
 * columns: 6 | 5 | 4, rail?, badgeFirst? ("best" marks the first card a best
 * seller), eager? (load the pictures at once, for a row on the first screen) }.
 */
import ProductCard from "./ProductCard.jsx";

export default function ProductGrid({
  products = [],
  branches = [],
  onAdd,
  columns = 6,
  rail = false,
  badgeFirst = null,
  eager = false,
}) {
  const classes = [`grid${[4, 5, 6].includes(columns) ? columns : 6}`, rail ? "rail" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes}>
      {products.map((product, index) => (
        <ProductCard
          key={product.id}
          product={product}
          branches={branches}
          onAdd={onAdd}
          badge={index === 0 ? badgeFirst : null}
          loading={eager ? "eager" : "lazy"}
        />
      ))}
    </div>
  );
}
