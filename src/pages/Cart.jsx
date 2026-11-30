/**
 * The cart as a page (/cart), in design v2's language: each line with its
 * stock at this address's pharmacy, how many, its total and Remove; then the
 * total, the till to pay and Checkout.
 *
 * The cart is kept in this browser, so the server cannot know it: the page
 * says it is reading the cart until it is running, then shows it.
 */
import { useEffect, useState } from "react";
import { useShop } from "../app/shop.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import Mpesa from "../components/Mpesa.jsx";
import PageHead from "../components/PageHead.jsx";
import PayTill from "../components/PayTill.jsx";
import QuantityStepper from "../components/QuantityStepper.jsx";
import { lineWords, maxFor, plural, productForLine } from "../shared/pieces.mjs";
import { buildCheckoutLink, buildProductsLink } from "../shared/routes.mjs";
import { lineStock } from "./basketNotes.js";

const TONE = { in: "in", low: "low", out: "out" };

export default function Cart() {
  const shop = useShop();
  const [ready, setReady] = useState(false);
  const { lines, count, totalText } = shop.basket;
  const chosen = shop.collect;

  useEffect(() => setReady(true), []);

  return (
    <div className="cart-page">
      <PageHead eyebrow="Your cart" title="Your cart" titleId="cart-title">
        {chosen ? (
          <>
            Collect from <b>{chosen.name}</b>, {chosen.town}, and pay its own till by <Mpesa />.
          </>
        ) : null}
      </PageHead>

      <section className="page-body" aria-labelledby="cart-title">
        <div className="wrap">
          {!ready ? (
            <p className="page-wait" role="status">
              Reading your cart…
            </p>
          ) : !lines.length ? (
            <EmptyState
              title="Your cart is empty"
              text="Walk around the studio and open a painting to add it, or browse every work."
            >
              <a className="btn btn-pine" href={buildProductsLink()}>
                <Icon name="search" />
                Shop everything
              </a>
              <a className="btn btn-line" href="/">
                Back to the studio
              </a>
            </EmptyState>
          ) : (
            <div className="cart-in">
              <div className="cart-main">
                <ul className="panel cart-lines" aria-label="In your cart">
                  {lines.map((line) => {
                    const { product } = line;
                    const stock = lineStock(productForLine(line), shop.branches, shop.collectAt);
                    const piece = line.unit === "piece";
                    const words = lineWords(line);
                    return (
                      <li key={line.key}>
                        <a
                          className={product.image?.photo === false ? "cl-img is-pictogram" : "cl-img"}
                          href={product.href}
                          tabIndex={-1}
                          aria-hidden="true"
                        >
                          {product.image ? (
                            <img src={product.image.src} width="88" height="88" alt="" loading="lazy" />
                          ) : null}
                        </a>
                        <div className="cl-main">
                          <a className="cl-name" href={product.href}>
                            {product.name}
                          </a>
                          {words !== String(line.quantity) ? <p className="cl-words">{words}</p> : null}
                          {piece && product.piecePriceText ? (
                            <p className="cl-unit">{product.piecePriceText} each</p>
                          ) : product.priceText ? (
                            <p className="cl-unit">
                              {product.priceText} {product.packSize > 1 ? "a pack" : "each"}
                            </p>
                          ) : null}
                          {stock.text ? (
                            <p className={`pc-stock ${TONE[stock.state] || ""}`}>
                              <span>{stock.text}</span>
                            </p>
                          ) : null}
                        </div>
                        {/* How many and the line's total: one row on a phone, wrapping when the phone is too narrow
                            for both; on a wider screen each keeps its own column of the line. */}
                        <div className="cl-buy">
                          <QuantityStepper
                            value={line.quantity}
                            onChange={(quantity) => shop.setQuantity(line.key, quantity)}
                            max={maxFor(line.unit)}
                            label={piece ? `${plural(product.pieceLabel, 2)} of ${product.name}` : product.name}
                          />
                          <p className="cl-total">{line.lineTotalText}</p>
                        </div>
                        <button
                          type="button"
                          className="cl-remove"
                          aria-label={`Remove ${words !== String(line.quantity) ? `${words} of ` : ""}${product.name}`}
                          onClick={() => shop.removeLine(line.key)}
                        >
                          <Icon name="x" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <aside className="panel cart-sum" aria-label="Total and payment">
                <p className="cs-total">
                  <span>
                    Total
                    <small>
                      {count} {count === 1 ? "item" : "items"}
                    </small>
                  </span>
                  <b>{totalText}</b>
                </p>
                {chosen ? (
                  <>
                    <p className="cs-pay">
                      You pay <b>{chosen.name}</b> by <Mpesa /> when you check out:{" "}
                      {chosen.mpesa?.prompt
                        ? "a prompt on your phone, or its till below."
                        : "to its till below."}
                    </p>
                    <PayTill branch={chosen} />
                  </>
                ) : null}
                <a className="btn btn-pine cs-go" href={buildCheckoutLink()}>
                  Checkout
                  <Icon name="arrow-right" />
                </a>
                <a className="more" href={buildProductsLink()}>
                  Keep shopping
                  <Icon name="arrow-right" />
                </a>
              </aside>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
