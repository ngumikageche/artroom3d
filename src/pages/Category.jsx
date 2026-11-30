/**
 * One shelf of the shop (/category/<slug>), drawn as ShelfView with its chip
 * marked. The page's data is `{ category, products, pages, pageNumber }`
 * (loaders.mjs); a shelf that does not exist never reaches here (the server
 * answers it 404).
 */
import { useRouter } from "../app/router.jsx";
import { buildCategoryLink, buildProductsLink, buildSearchLink } from "../shared/routes.mjs";
import ShelfView from "./ShelfView.jsx";

export default function Category({ page }) {
  const router = useRouter();
  const category = page?.category || { name: "Shelf", slug: "" };
  const base = buildCategoryLink(category);
  const count = category.productCount;
  const products = page?.products || [];
  const pageNumber = page?.pageNumber || 1;
  const pages = page?.pages || 1;

  return (
    <ShelfView
      crumbs={[{ label: "Shop", href: buildProductsLink() }]}
      eyebrow="Shop by category"
      title={category.name}
      lede={
        category.description ||
        (count
          ? `${count} ${count === 1 ? "product" : "products"} in this collection.`
          : null)
      }
      current={category.slug}
      products={products}
      pageNumber={pageNumber}
      pages={pages}
      hrefFor={(number) => (number > 1 ? `${base}?page=${number}` : base)}
      countText={
        pages > 1
          ? `Page ${pageNumber} of ${pages}`
          : `${products.length} ${products.length === 1 ? "product" : "products"}`
      }
      empty={{
        title: "Nothing on this shelf yet",
        text: "New works arrive often. Ask the studio about what you are looking for.",
      }}
      onSearch={(text) => router.go(buildSearchLink(text))}
    />
  );
}
