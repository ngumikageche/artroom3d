/**
 * Design v2's category bar: "All categories" (which opens the full list),
 * the shop's top shelves, Offers while something is marked down, and
 * "Upload a prescription". Hidden on phones, where the menu holds the same.
 * Receives { categories (the top shelves, as categoryView), offers (whether
 * to show Offers), currentSlug?, onOpenAll }.
 */
import { buildBlogLink, buildCategoryLink, buildOffersLink } from "../shared/routes.mjs";
import Icon from "./Icon.jsx";

export default function CategoryNav({ categories = [], offers = false, currentSlug = "", onOpenAll }) {
  return (
    <nav className="nav" aria-label="Shop by category">
      <div className="wrap">
        <button className="allcats" type="button" onClick={onOpenAll} aria-haspopup="dialog">
          <Icon name="menu" />
          All categories
        </button>
        {categories.map((category) => (
          <a
            key={category.slug}
            className="l"
            href={buildCategoryLink(category)}
            aria-current={category.slug === currentSlug ? "page" : undefined}
          >
            {category.name}
          </a>
        ))}
        {offers ? (
          <a className="l hot" href={buildOffersLink()}>
            Offers
          </a>
        ) : null}
        <a className="rx-link" href={buildBlogLink()}>
          Colour Journal
        </a>
      </div>
    </nav>
  );
}
