/**
 * Design v2's bar along the bottom of a phone's screen: Home, Categories (the
 * full list), WhatsApp to the pharmacy collected from, the cart with its
 * count, and Account. Shown on phones only. Receives { current (the route's
 * name), branch, cartCount, onOpenMenu, onOpenCart }.
 */
import { buildAccountLink, buildHomeLink } from "../shared/routes.mjs";
import Icon from "./Icon.jsx";

export default function BottomNav({ current = "", branch = null, cartCount = 0, onOpenMenu, onOpenCart }) {
  const count = Number(cartCount) || 0;
  return (
    <nav className="bnav" aria-label="Phone menu">
      <a
        className={current === "home" ? "on" : undefined}
        href={buildHomeLink()}
        aria-current={current === "home" ? "page" : undefined}
      >
        <Icon name="home" />
        Home
      </a>
      <button type="button" onClick={onOpenMenu} aria-haspopup="dialog">
        <Icon name="grid" />
        Categories
      </button>
      {branch?.whatsappHref ? (
        <a href={branch.whatsappHref} aria-label={`WhatsApp ${branch.name}`}>
          <span className="wa-c" aria-hidden="true">
            <Icon name="whatsapp" />
          </span>
          WhatsApp
        </a>
      ) : (
        <span aria-hidden="true" />
      )}
      <button
        type="button"
        onClick={onOpenCart}
        aria-label={count === 1 ? "Cart: 1 item" : `Cart: ${count} items`}
      >
        <Icon name="bag" />
        {count ? <b className="cart-count">{count}</b> : null}
        Cart
      </button>
      <a className={current === "account" ? "on" : undefined} href={buildAccountLink()}>
        <Icon name="user" />
        Account
      </a>
    </nav>
  );
}
