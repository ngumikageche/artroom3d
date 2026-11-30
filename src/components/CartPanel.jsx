/**
 * The cart as a panel from the right, in design v2's look: where the order
 * will be collected, its lines with quantity steppers, the total, the till to
 * pay, and Checkout.
 * Receives { open, onClose, lines: [CartLine], branch (the chosen one),
 * totalText, onQuantity(key, quantity), onRemove(key), checkoutHref }. It is
 * a modal dialog: Escape and the backdrop close it, and focus moves into it
 * when it opens and back to where it was when it closes.
 */
import { useEffect, useId, useRef } from "react";
import { lineWords } from "../shared/pieces.mjs";
import Icon from "./Icon.jsx";
import MpesaChip from "./MpesaChip.jsx";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** "Buy Goods 9006125 or Paybill 522533, account 8134478": the branch's tills, as one sentence's end. */
function tillWords(mpesa) {
  const ways = [];
  if (mpesa?.buyGoods) ways.push(`Buy Goods ${mpesa.buyGoods}`);
  if (mpesa?.paybill?.number) {
    ways.push(
      mpesa.paybill.account
        ? `Paybill ${mpesa.paybill.number}, account ${mpesa.paybill.account}`
        : `Paybill ${mpesa.paybill.number}`,
    );
  }
  return ways.join(" or ");
}

export default function CartPanel({
  open,
  onClose,
  lines = [],
  branch,
  totalText,
  onQuantity,
  onRemove,
  checkoutHref = "/checkout",
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  // Held in a ref so a parent's new onClose on each render does not re-run the effect (and move focus).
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
  const tills = tillWords(branch?.mpesa);

  return (
    <div className="cart-panel">
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      {/* A link taken here (Checkout) closes the panel, as the menu drawer does: pages change without a reload, so
          the panel and its scrim stayed open over the checkout form and blocked every click on it. */}
      <aside
        className="panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panelRef}
        onClick={(event) => event.target.closest("a") && onClose?.()}
      >
        <div className="dh">
          <h2 id={titleId}>Your cart</h2>
          <button className="x" type="button" ref={closeRef} onClick={onClose} aria-label="Close the cart">
            <Icon name="x" />
          </button>
        </div>

        {branch ? (
          <p className="dstop">
            <Icon name="pin" />
            <span>
              Collect from{" "}
              <b>
                {branch.shortName}, {branch.town}
              </b>
            </span>
          </p>
        ) : null}

        {lines.length ? (
          <ul className="citems">
            {lines.map((line) => (
              <li key={line.key}>
                {line.product.image ? (
                  <img
                    className={line.product.image.photo === false ? "is-pictogram" : undefined}
                    src={line.product.image.src}
                    width="56"
                    height="56"
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="cimg-none" aria-hidden="true">
                    <Icon name="bag" />
                  </span>
                )}
                <div className="cbody">
                  <p className="cn">{line.product.name}</p>
                  {lineWords(line) !== String(line.quantity) ? <p className="cq">{lineWords(line)}</p> : null}
                  <p className="cp">{line.lineTotalText || line.product.priceText}</p>
                  {line.note ? <p className="cw">{line.note}</p> : null}
                  <button className="cremove" type="button" onClick={() => onRemove?.(line.key)}>
                    Remove<span className="sr-only"> {line.product.name}</span>
                  </button>
                </div>
                <div className="qty">
                  <button
                    type="button"
                    aria-label={`One fewer ${line.product.name}`}
                    onClick={() =>
                      line.quantity > 1 ? onQuantity?.(line.key, line.quantity - 1) : onRemove?.(line.key)
                    }
                  >
                    <Icon name="minus" />
                  </button>
                  <span className="qn">{line.quantity}</span>
                  <button
                    type="button"
                    aria-label={`One more ${line.product.name}`}
                    onClick={() => onQuantity?.(line.key, line.quantity + 1)}
                  >
                    <Icon name="plus" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cempty">Your cart is empty.</p>
        )}

        <div className="dfoot">
          <div className="tot">
            <span>Total</span>
            <b>{totalText}</b>
          </div>
          {branch && tills ? (
            <p className="paybox">
              <MpesaChip />
              <span>
                Pay <b>{branch.name}</b>: {tills}.
              </span>
            </p>
          ) : null}
          {lines.length ? (
            <a className="btn btn-pine wide" href={checkoutHref}>
              Checkout
              <Icon name="arrow-right" />
            </a>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
