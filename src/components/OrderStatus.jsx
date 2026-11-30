/**
 * Where an order stands: four steps (placed, checked by a pharmacist, ready
 * to collect at its pharmacy, collected; or on its way and delivered, for an
 * order RegEx delivers), or a cancelled order said plainly;
 * then what has been paid and what is still due, with the till, and what is
 * in it. Receives { order } (RegEx's public order detail: tracking_number,
 * status, status_label, payment, items, total) and { branch } (the pharmacy
 * it is collected from, when known).
 */
import { orderLineWords } from "../shared/pieces.mjs";
import { displayPhone } from "../shared/branches.mjs";
import { priceText } from "../shared/cards.mjs";
import Icon from "./Icon.jsx";
import Mpesa from "./Mpesa.jsx";
import PayTill from "./PayTill.jsx";

// How far along each of RegEx's statuses is, on a collection order's four steps.
const STEP_OF = {
  pending_confirmation: 0,
  prescription_review: 1,
  processing: 1,
  packed: 2,
  dispatched: 2,
  out_for_delivery: 2,
  delivered: 3,
};

export default function OrderStatus({ order, branch = null }) {
  const status = String(order.status || "pending_confirmation");
  const cancelled = status === "cancelled";
  const step = STEP_OF[status] ?? 0;
  const where = branch ? [branch.place, branch.town].filter(Boolean).join(", ") : "";
  const method = String(order.delivery?.method || "pickup").toLowerCase();
  const delivered = !["pickup", "collection", "store_pickup"].includes(method);
  const steps = [
    { title: "Order placed", text: "We have your order." },
    {
      title: status === "prescription_review" ? "Prescription being checked" : "Being checked",
      text: "We check every order before it is packed.",
    },
    delivered
      ? { title: "On its way", text: "Packed and with the rider." }
      : {
          title: branch ? `Ready to collect at ${branch.name}` : "Ready to collect",
          text: where ? `Packed and waiting at ${where}.` : "Packed and waiting at the studio.",
        },
    delivered ? { title: "Delivered", text: "Handed over at your door." } : { title: "Collected", text: "Handed over at the counter." },
  ];
  const payment = order.payment || {};
  const paid = Number(payment.paid) || 0;
  const due = Number(payment.due) || 0;
  const items = Array.isArray(order.items) ? order.items : [];

  return (
    <section className="order-status" aria-labelledby="order-status-title">
      <div className="ost-top">
        <p className="eyebrow">Order</p>
        <h2 className="ost-h" id="order-status-title">
          <span className="nowrap">{order.tracking_number || order.id}</span>
        </h2>
        <p className={cancelled ? "ost-label is-cancelled" : "ost-label"}>{order.status_label || status}</p>
      </div>

      {cancelled ? (
        <p className="ost-cancelled">
          <Icon name="alert" />
          <span>
            This order was cancelled.
            {branch?.telHref ? (
              <>
                {" "}
                Questions? Call{" "}
                <a className="nowrap" href={branch.telHref}>
                  {branch.phone}
                </a>
                .
              </>
            ) : null}
          </span>
        </p>
      ) : (
        <ol className="ost-steps">
          {steps.map((item, index) => (
            <li
              key={item.title}
              className={index < step ? "is-done" : index === step ? "is-now" : "is-later"}
            >
              <span className="ost-ring" aria-hidden="true">
                {index < step ? <Icon name="check" /> : index + 1}
              </span>
              <span className="ost-words">
                <b>{item.title}</b>
                {index === step ? <span className="sr-only"> (where your order is now)</span> : null}
                <span>{item.text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      {paid > 0 || (due > 0 && !cancelled) ? (
        <div className="ost-money">
          {paid > 0 ? (
            <p className="ost-paid">
              <Icon name="check" />
              <span>
                Paid <b className="nowrap">{priceText(paid)}</b>
                {payment.reference ? (
                  <>
                    {" "}
                    · <Mpesa /> reference <span className="nowrap">{payment.reference}</span>
                  </>
                ) : null}
              </span>
            </p>
          ) : null}
          {due > 0 && !cancelled ? (
            <>
              <p className="ost-due">
                To pay: <b className="nowrap">{priceText(due)}</b>
                {payment.failure_reason ? (
                  <span className="ost-why"> The last try did not go through: {payment.failure_reason}</span>
                ) : null}
              </p>
              {/* The pharmacy's own account where it has one, as the confirmation shows (RegEx: the account typed for
                  the branch, else the order's number). The order's number alone told a Tenara customer to pay
                  Paybill 522533 with an account that is not Tenara's 8134478. */}
              {branch ? (
                <PayTill branch={branch} account={branch.mpesa?.paybill?.account ? "" : order.tracking_number || ""} />
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {items.length ? (
        <div className="ost-items">
          <h3>In this order</h3>
          <ul>
            {items.map((item, index) => (
              <li key={`${item.product_id || item.name}-${index}`}>
                <span>{item.name || item.product_name || "Item"}</span>
                <span className="ost-qty">{orderLineWords(item)}</span>
              </li>
            ))}
          </ul>
          {order.total ? (
            <p className="ost-total">
              Total <b className="nowrap">{priceText(order.total)}</b>
            </p>
          ) : null}
        </div>
      ) : null}

      {branch?.telHref || branch?.whatsappHref ? (
        <p className="ost-ask">
          Questions about it?{" "}
          {branch.telHref ? <a href={branch.telHref}>Call {displayPhone(branch.phone)}</a> : null}
          {branch.telHref && branch.whatsappHref ? " or " : null}
          {branch.whatsappHref ? <a href={branch.whatsappHref}>WhatsApp {branch.shortName}</a> : null}.
        </p>
      ) : null}
    </section>
  );
}
