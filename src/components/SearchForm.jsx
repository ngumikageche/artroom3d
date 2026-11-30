/**
 * Design v2's search box: a search of the whole shop that works as a plain
 * form (GET /products?q=) and, given onSearch(query), moves to the results
 * without reloading. Receives { placeholder, onSearch, defaultValue? (what the
 * box starts with, such as the search being shown), children } (children sit
 * at the box's end: the Search button, or the phone's Prescription link).
 */
import { buildProductsLink } from "../shared/routes.mjs";
import Icon from "./Icon.jsx";

export default function SearchForm({
  placeholder = "Search the shop",
  onSearch,
  defaultValue = "",
  children,
}) {
  function submit(event) {
    const query = String(new FormData(event.currentTarget).get("q") || "").trim();
    if (!onSearch || !query) return;
    event.preventDefault();
    onSearch(query);
  }

  return (
    <form className="search" role="search" action={buildProductsLink()} method="get" onSubmit={submit}>
      <Icon name="search" />
      <input
        key={defaultValue}
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-label="Search the shop"
        enterKeyHint="search"
      />
      {children}
    </form>
  );
}
