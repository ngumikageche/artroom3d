/**
 * After checkout: the order's number, the pharmacy it will be collected
 * from, and how it is being paid. For "Pay with M-Pesa", what became of the
 * prompt (sending, sent to the phone, or not sent, with a retry); the till is
 * always there for paying from the M-Pesa menu instead. Receives { order: {
 * trackingNumber, totalText, phone, account }, branch, deliverTo (where it
 * is delivered, "" when it is collected), method ("stk" |
 * "paybill"), prompt: { state ("idle" | "check" | "sending" | "sent" |
 * "failed"), error }, onPromptAgain, trackHref, check (the shop's robot check
 * when it asks for one before a prompt, or null) and checkReady (whether it
 * has been ticked) }.
 */
import { displayPhone } from "../shared/branches.mjs";
import { buildProductsLink } from "../shared/routes.mjs";
import Icon from "./Icon.jsx";
import Mpesa from "./Mpesa.jsx";
import PayTill from "./PayTill.jsx";

export default function OrderPlaced({
  order,
  branch,
  deliverTo = "",
  method = "paybill",
  prompt = { state: "idle", error: "" },
  onPromptAgain,
  trackHref,
  check = null,
  checkReady = true,
}) {
  const phone = displayPhone(order.phone);
  return (
    <section className="order-placed" aria-labelledby="order-placed-title">
      <div className="op-top">
        <span className="op-mark" aria-hidden="true">
          <Icon name="check" />
        </span>
        <div>
          <p className="eyebrow">Order placed</p>
          <h2 className="op-h" id="order-placed-title">
            Your order number is <span className="nowrap">{order.trackingNumber}</span>
          </h2>
        </div>
      </div>

      {deliverTo ? (
        <p className="op-where">
          <Icon name="pin" />
          <span>
            We deliver it to <b>{deliverTo}</b> from {branch?.name || "the studio"}. We check your order, and we let you
            know when it is on its way.
          </span>
        </p>
      ) : branch ? (
        <p className="op-where">
          <Icon name="store" />
          <span>
            Collect from <b>{branch.name}</b>
            {branch.place ? `, ${branch.place}` : ""}, {branch.town}. We check your order, and we
            let you know when it is packed.
          </span>
        </p>
      ) : null}

      {method === "stk" ? (
        <div className={`op-prompt is-${prompt.state}`} role="status">
          {prompt.state === "check" ? (
            <>
              <p className="op-prompt-h">
                <Icon name="phone" />
                One tick, and we send the <Mpesa /> prompt
              </p>
              <p>
                Tick the box below to show you are not a robot. The prompt then goes to {phone} for{" "}
                <b className="nowrap">{order.totalText}</b>.
              </p>
              {check}
            </>
          ) : null}
          {prompt.state === "sending" ? (
            <p>
              Sending the <Mpesa /> prompt to {phone}…
            </p>
          ) : null}
          {prompt.state === "sent" ? (
            <>
              <p className="op-prompt-h">
                <Icon name="phone" />
                Check your phone for the <Mpesa /> prompt
              </p>
              <p>
                It asks you to pay <b className="nowrap">{order.totalText}</b> to{" "}
                {branch?.name || "the studio"}. Enter your PIN to finish. No prompt after a minute?
              </p>
              {check}
              <button type="button" className="btn btn-line" onClick={onPromptAgain} disabled={!checkReady}>
                Send the prompt again
              </button>
            </>
          ) : null}
          {prompt.state === "failed" ? (
            <>
              <p className="op-prompt-h">
                <Icon name="alert" />
                The prompt was not sent
              </p>
              <p>
                {prompt.error} You can try again, or pay from your <Mpesa /> menu below.
              </p>
              {check}
              <button type="button" className="btn btn-line" onClick={onPromptAgain} disabled={!checkReady}>
                Try the prompt again
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {branch ? (
        <div className="op-till">
          <p className="op-till-h">
            {method === "stk" ? "Or pay" : "Pay"} from your <Mpesa /> menu
          </p>
          <PayTill branch={branch} account={order.account} amountText={order.totalText} />
        </div>
      ) : null}

      <div className="op-acts">
        {trackHref ? (
          <a className="btn btn-pine" href={trackHref}>
            Follow your order
            <Icon name="arrow-right" />
          </a>
        ) : null}
        <a className="btn btn-line" href={buildProductsLink()}>
          Keep shopping
        </a>
      </div>
    </section>
  );
}
