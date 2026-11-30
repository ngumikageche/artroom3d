/**
 * The shop's shelves as v2's chips, for the pages of the shop: "Everything",
 * each shelf with products, and Offers while something is marked down; the
 * one being shown is marked. Wraps on a laptop, scrolls sideways on a phone.
 * Receives { categories (categoryView), current ("all" | "offers" | a slug),
 * offers (whether to show Offers) }.
 */
import { buildCategoryLink, buildOffersLink, buildProductsLink } from "../shared/routes.mjs";

export default function CategoryChips({ categories = [], current = "", offers = false }) {
  const shelves = categories.filter((category) => category.productCount > 0);
  const chip = (key, label, href, extra = "") => {
    const on = key === current;
    return (
      <a
        key={key}
        className={["chip", on ? "on" : "", extra].filter(Boolean).join(" ")}
        href={href}
        aria-current={on ? "page" : undefined}
      >
        {label}
      </a>
    );
  };
  return (
    <nav className="shelf-chips" aria-label="Shelves">
      {chip("all", "Everything", buildProductsLink())}
      {shelves.map((category) => chip(category.slug, category.name, buildCategoryLink(category)))}
      {offers ? chip("offers", "Offers", buildOffersLink(), "is-hot") : null}
    </nav>
  );
}
