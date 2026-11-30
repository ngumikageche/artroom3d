/**
 * The page for an address with nothing at it. The server answers it with a
 * 404 status, so search engines drop the address; the visitor gets a way on:
 * a search of the shop, the pages most people want, and the pharmacist.
 */
import { useRouter } from "../app/router.jsx";
import { useShop } from "../app/shop.jsx";
import EmptyState from "../components/EmptyState.jsx";
import PageHead from "../components/PageHead.jsx";
import SearchForm from "../components/SearchForm.jsx";
import { buildProductsLink, buildSearchLink } from "../shared/routes.mjs";

export default function NotFound() {
  const shop = useShop();
  const router = useRouter();
  const branch = shop.collect || shop.home;
  return (
    <div className="not-found">
      <PageHead
        eyebrow="Page not found"
        title="We could not find that page"
        titleId="not-found-title"
        crumbLabel="Page not found"
        aside={
          <SearchForm
            placeholder="Search works, artists or colours"
            onSearch={(text) => router.go(buildSearchLink(text))}
          >
            <button className="go" type="submit">
              Search
            </button>
          </SearchForm>
        }
      >
        It may have moved, or the product may no longer be listed. Search the shop, or ask us.
      </PageHead>
      <section className="page-body" aria-labelledby="not-found-title">
        <div className="wrap">
          <EmptyState
            title="Where to next?"
            text="Every work in the studio is one search away, or walk back into the studio and look around."
            branch={branch}
          >
            <a className="btn btn-line" href={buildProductsLink()}>
              All products
            </a>
            <a className="btn btn-line" href="/">
              Back to the studio
            </a>
          </EmptyState>
        </div>
      </section>
    </div>
  );
}
