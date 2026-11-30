/**
 * Design v2's header: the address's logo, the search, Account and the cart
 * with its count and total. On a phone the header keeps the logo, Account
 * and the cart, and the row under it holds the search (with "Prescription").
 * The address decides the pharmacy, so there is no pharmacy to pick.
 * Receives { brand, cart: { count, totalText }, onOpenCart, onOpenMenu,
 * onSearch(query), accountName (the signed-in customer's first name, "" when
 * nobody is signed in) }.
 */
import { useEffect } from "react";
import { buildAccountLink, buildHomeLink } from "../shared/routes.mjs";
import Icon from "./Icon.jsx";
import Logo from "./Logo.jsx";
import SearchForm from "./SearchForm.jsx";

export default function SiteHeader({
  brand,
  cart = { count: 0, totalText: "" },
  onOpenCart,
  onOpenMenu,
  onSearch,
  accountName = "",
}) {
  // Once the page has scrolled, the header floats on a soft shadow (styles read data-scrolled on the page root).
  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      if (window.scrollY > 8) root.setAttribute("data-scrolled", "");
      else root.removeAttribute("data-scrolled");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const count = Number(cart.count) || 0;
  const items = count === 1 ? "1 item" : `${count} items`;

  return (
    <>
      <header className="hdr">
        <div className="wrap">
          <button className="menu-btn" type="button" aria-label="Menu" onClick={onOpenMenu}>
            <Icon name="menu" />
          </button>
          <a className="logo" href={buildHomeLink()}>
            <Logo brand={brand} />
          </a>
          <SearchForm placeholder="Search works, artists or colours" onSearch={onSearch}>
            <button className="go" type="submit">
              Search
            </button>
          </SearchForm>
          <div className="hdr-actions">
            <a className="act" href={buildAccountLink()}>
              <Icon name="user" />
              <span>
                <small>{accountName ? `Hello, ${accountName}` : "Hello, sign in"}</small>
                <strong>{accountName ? "Your account" : "Account"}</strong>
              </span>
            </a>
            <button
              className="act"
              type="button"
              onClick={onOpenCart}
              aria-label={cart.totalText ? `Your cart: ${items}, ${cart.totalText}` : `Your cart: ${items}`}
            >
              <Icon name="bag" />
              {count ? <b className="cart-count">{count}</b> : null}
              <span>
                <small>Your cart</small>
                <strong>{cart.totalText || "Empty"}</strong>
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="msearch">
        <SearchForm placeholder="Search artworks" onSearch={onSearch} />
      </div>
    </>
  );
}
