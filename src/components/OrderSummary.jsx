/**
 * The order at a glance, beside checkout: each line with its picture, how
 * many and its total (and a stock note when it is short at this address's
 * pharmacy), the delivery fee when it is delivered, then the total and where
 * it is collected or delivered. Receives { lines: [CartLine with note?],
 * totalText, branch, delivery?: { feeText, to } }.
 */
import { itemCount, lineWords } from "../shared/pieces.mjs";
import Icon from "./Icon.jsx";

export default function OrderSummary({ lines = [], totalText = "", branch = null, delivery = null }) {
  const count = itemCount(lines);
  return (
    <aside className="order-summary" aria-labelledby="order-summary-title">
      <h2 className="os-h" id="order-summary-title">
        Your order
        <small>
          {count} {count === 1 ? "item" : "items"}
        </small>
      </h2>
      <ul className="os-lines">
        {lines.map((line) => (
          <li key={line.key}>
            <span className={line.product.image?.photo === false ? "os-img is-pictogram" : "os-img"}>
              {line.product.image ? (
                <img src={line.product.image.src} width="56" height="56" alt="" loading="lazy" />
              ) : null}
              <b className="os-qty">
                <span className="sr-only">Quantity </span>
                {line.quantity}
              </b>
            </span>
            <span className="os-name">
              {line.product.name}
              {lineWords(line) !== String(line.quantity) ? <small className="os-note">{lineWords(line)}</small> : null}
              {line.note ? <small className="os-note">{line.note}</small> : null}
            </span>
            <span className="os-total">{line.lineTotalText}</span>
          </li>
        ))}
      </ul>
      {delivery ? (
        <p className="os-sum os-fee">
          <span>Delivery</span>
          <span>{delivery.feeText}</span>
        </p>
      ) : null}
      <p className="os-sum">
        <span>Total</span>
        <b>{totalText}</b>
      </p>
      {delivery?.to ? (
        <p className="os-where">
          <Icon name="pin" />
          <span>
            Delivered to <b>{delivery.to}</b>
          </span>
        </p>
      ) : branch && !delivery ? (
        <p className="os-where">
          <Icon name="pin" />
          <span>
            Collect from <b>{branch.name}</b>, {branch.town}
          </span>
        </p>
      ) : null}
    </aside>
  );
}
