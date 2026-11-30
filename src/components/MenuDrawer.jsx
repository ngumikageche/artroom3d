/**
 * The full list of the shop's shelves, with the pages about the pharmacies
 * under it, in a panel from the left: what "All categories", the phone's menu
 * button and the phone's "Categories" open. A modal dialog: Escape and the
 * backdrop close it, and focus moves in and back. Receives { open, onClose,
 * categories (categoryView), offers (whether to list Offers), branch (the one
 * collected from) }.
 */
import { useEffect, useId, useRef } from "react";
import {
  buildAboutLink,
  buildCategoryLink,
  buildContactLink,
  buildOffersLink,
  buildBlogLink,
  buildProductsLink,
  buildTrackOrderLink,
} from "../shared/routes.mjs";
import Icon from "./Icon.jsx";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function MenuDrawer({ open, onClose, categories = [], offers = false, branch = null }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // While open: focus moves in, Escape closes, Tab stays inside, and the page behind does not scroll.
  useEffect(() => {
    if (!open) return undefined;
    const returnTo = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const stops = [...panelRef.current.querySelectorAll(FOCUSABLE)];
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      if (returnTo && typeof returnTo.focus === "function" && document.contains(returnTo)) returnTo.focus();
    };
  }, [open]);

  if (!open) return null;
  const shelves = categories.filter((category) => category.productCount > 0);

  // A click on a link closes the panel as the page moves on.
  return (
    <div className="menu-drawer">
      <div className="md-scrim" onClick={onClose} aria-hidden="true" />
      <aside
        className="md-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panelRef}
        onClick={(event) => event.target.closest("a") && onClose?.()}
      >
        <div className="md-head">
          <h2 id={titleId}>All categories</h2>
          <button className="md-x" type="button" ref={closeRef} onClick={onClose} aria-label="Close the menu">
            <Icon name="x" />
          </button>
        </div>
        <ul className="md-cats">
          <li>
            <a href={buildProductsLink()}>
              <span className="md-ring is-all" aria-hidden="true">
                <Icon name="grid" />
              </span>
              Everything in the shop
            </a>
          </li>
          {shelves.map((category) => (
            <li key={category.slug}>
              <a href={buildCategoryLink(category)}>
                <span className="md-ring" aria-hidden="true">
                  {category.image ? (
                    <img src={category.image} width="56" height="56" alt="" loading="lazy" />
                  ) : (
                    <Icon name="grid" />
                  )}
                </span>
                {category.name}
              </a>
            </li>
          ))}
          {offers ? (
            <li>
              <a className="md-hot" href={buildOffersLink()}>
                <span className="md-ring is-hot" aria-hidden="true" />
                Offers
              </a>
            </li>
          ) : null}
        </ul>
        <ul className="md-links">
          <li>
            <a href={buildBlogLink()}>
              <Icon name="leaf" />
              Colour Journal
            </a>
          </li>
          <li>
            <a href={buildTrackOrderLink()}>
              <Icon name="bag" />
              Track an order
            </a>
          </li>
          <li>
            <a href={buildAboutLink()}>
              <Icon name="shield" />
              About us
            </a>
          </li>
          <li>
            <a href={buildContactLink()}>
              <Icon name="phone" />
              Contact
            </a>
          </li>
        </ul>
        {branch?.telHref ? (
          <p className="md-call">
            Speak to the studio:{" "}
            <a className="nowrap" href={branch.telHref}>
              {branch.phone}
            </a>
          </p>
        ) : null}
      </aside>
    </div>
  );
}
