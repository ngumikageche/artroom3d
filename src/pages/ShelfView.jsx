/**
 * A shelf of the shop, in design v2's language: the page head with the
 * search beside the title, the shelves as chips, the product cards (five
 * across on a laptop) and the pages. With nothing to show, the pharmacist is
 * offered instead. The shop, its searches, its offers and each category draw
 * this, each with its own words. Receives { crumbs, eyebrow, title, crumbLabel?, lede,
 * current (the chip to mark), products, pageNumber, pages, hrefFor, countText,
 * empty: { title, text }, query, onSearch }.
 */
import { useShop } from "../app/shop.jsx";
import CategoryChips from "../components/CategoryChips.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import PageHead from "../components/PageHead.jsx";
import Pagination from "../components/Pagination.jsx";
import ProductGrid from "../components/ProductGrid.jsx";
import SearchForm from "../components/SearchForm.jsx";
import SearchMissPanel from "../components/SearchMissPanel.jsx";
import { useToast } from "../components/Toast.jsx";
import { buildProductsLink } from "../shared/routes.mjs";
import { showsMissPanel } from "../shared/searchMiss.mjs";

export default function ShelfView({
  crumbs = [],
  eyebrow,
  title,
  crumbLabel,
  lede,
  current = "",
  products = [],
  pageNumber = 1,
  pages = 1,
  hrefFor,
  countText = "",
  empty = {},
  query = "",
  onSearch,
}) {
  const shop = useShop();
  const say = useToast();
  const chosen = shop.collect;

  const onAdd = (product) => {
    shop.addToBasket(product);
    say(`${product.name} added to your cart`);
  };

  return (
    <div className="shelf-page">
      <PageHead
        crumbs={crumbs}
        eyebrow={eyebrow}
        title={title}
        crumbLabel={crumbLabel}
        titleId="shelf-title"
        aside={
          <SearchForm
            placeholder="Search works, artists or colours"
            onSearch={onSearch}
            defaultValue={query}
          >
            <button className="go" type="submit">
              Search
            </button>
          </SearchForm>
        }
      >
        {lede}
      </PageHead>

      <section className="page-body" aria-labelledby="shelf-title">
        <div className="wrap">
          <CategoryChips categories={shop.categories} current={current} offers={shop.hasOffers} />
          {products.length ? (
            <>
              <p className="shelf-count" aria-live="polite">
                <span>{countText}</span>
                {chosen ? (
                  <span className="shelf-collect">
                    <Icon name="pin" />
                    Collect from{" "}
                    <b>
                      {chosen.shortName}, {chosen.town}
                    </b>
                  </span>
                ) : null}
              </p>
              <ProductGrid products={products} branches={shop.branches} onAdd={onAdd} columns={5} />
              <Pagination page={pageNumber} pages={pages} hrefFor={hrefFor} />
            </>
          ) : showsMissPanel({ query, products, pageNumber }) ? (
            <SearchMissPanel term={query} branch={chosen} />
          ) : (
            <EmptyState
              title={empty.title || "Nothing on these shelves yet"}
              text={
                empty.text ||
                "New works arrive often. Ask the studio about what you are looking for."
              }
              branch={chosen}
            >
              <a className="btn btn-line" href={buildProductsLink()}>
                See everything in the shop
              </a>
            </EmptyState>
          )}
        </div>
      </section>
    </div>
  );
}
