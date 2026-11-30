/**
 * The shop: everything, a search (/products?q=), or the offers (/offers).
 *
 * The page's data is one page of products (loaders.mjs, `{ products, pages,
 * pageNumber, query, corrected }`), drawn by ShelfView. `corrected` is set
 * when RegEx found nothing for the words typed and listed the shop's own
 * words instead ("vasline" -> "vaseline"); the page says so. Offers are the products on that
 * page shown with a former price, never a prescription-only medicine.
 */
import { useRouter } from "../app/router.jsx";
import { useShop } from "../app/shop.jsx";
import { buildOffersLink, buildProductsLink, buildSearchLink } from "../shared/routes.mjs";
import ShelfView from "./ShelfView.jsx";

/** The address of another page of the same list. */
function pageHref(base, query, number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (number > 1) params.set("page", String(number));
  const search = params.toString();
  return search ? `${base}?${search}` : base;
}

/** "24 products", "Page 2 of 5". */
function countOf(products, pageNumber, pages) {
  if (pages > 1) return `Page ${pageNumber} of ${pages}`;
  return `${products.length} ${products.length === 1 ? "product" : "products"}`;
}

export default function Products({ route, page }) {
  const shop = useShop();
  const router = useRouter();
  const offers = route?.route === "offers";
  const query = page?.query || "";
  const corrected = (query && page?.corrected) || "";
  const all = page?.products || [];
  const products = offers ? all.filter((product) => product.wasText && !product.requiresPrescription) : all;
  const pageNumber = page?.pageNumber || 1;
  const pages = offers ? 1 : page?.pages || 1;
  const names = shop.branches.map((branch) => branch.name).join(" and ");
  const onSearch = (text) => router.go(buildSearchLink(text));

  if (offers) {
    return (
      <ShelfView
        crumbs={[{ label: "Shop", href: buildProductsLink() }]}
        eyebrow="Offers"
        title="On offer now"
        crumbLabel="Offers"
        lede="Works marked down at the moment, while they last."
        current="offers"
        products={products}
        pageNumber={1}
        pages={1}
        hrefFor={() => buildOffersLink()}
        countText={`${products.length} ${products.length === 1 ? "product" : "products"} marked down`}
        empty={{
          title: "Nothing is marked down today",
          text: "Have a look through everything instead, or ask us.",
        }}
        onSearch={onSearch}
      />
    );
  }

  return (
    <ShelfView
      crumbs={query ? [{ label: "Shop", href: buildProductsLink() }] : []}
      eyebrow={query ? "Search" : "The shop"}
      title={query ? `Results for “${corrected || query}”` : "Everything in the shop"}
      crumbLabel={query ? "Search" : "Shop"}
      lede={
        corrected
          ? `No results for “${query}”. Showing results for “${corrected}”.`
          : query
            ? null
            : `One catalogue from ${names}. Every product says where it is in stock.`
      }
      current={query ? "" : "all"}
      products={products}
      pageNumber={pageNumber}
      pages={pages}
      hrefFor={(number) => pageHref(buildProductsLink(), query, number)}
      countText={countOf(products, pageNumber, pages)}
      empty={
        query
          ? {
              title: `Nothing called “${query}” on the shelves`,
              text: "New works arrive often. Ask the studio about what you are looking for.",
            }
          : {}
      }
      query={query}
      onSearch={onSearch}
    />
  );
}
