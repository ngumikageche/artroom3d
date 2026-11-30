/**
 * Follow an order (/track): its number and the phone it was placed with, as
 * RegEx asks of a guest, then where it stands (OrderStatus) from GET
 * /public/orders/<number>?phone=... Arriving with ?ref= and ?phone= (the link
 * after checkout) looks the order up straight away. A signed-in customer
 * sees their own orders first, each opening to where it stands, with no
 * number to type; the form stays for an order placed without signing in.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useAccount } from "../app/account.jsx";
import { useRouter } from "../app/router.jsx";
import { useShop } from "../app/shop.jsx";
import Icon from "../components/Icon.jsx";
import OrderStatus from "../components/OrderStatus.jsx";
import PageHead from "../components/PageHead.jsx";
import TextField from "../components/TextField.jsx";
import { telNumber } from "../shared/branches.mjs";
import { Orders } from "./Account.jsx";
import { askShop } from "./sendToShop.js";

export default function Track() {
  const shop = useShop();
  const account = useAccount();
  const ids = useId();
  const { url } = useRouter();
  const start = new URLSearchParams(String(url).split("?")[1] || "");
  const [ref, setRef] = useState(start.get("ref") || "");
  // The phone from the link after checkout, as the box beside "+254" shows it.
  const [phone, setPhone] = useState(() =>
    (start.get("phone") || "").replace(/^\+?254/, "").replace(/^0/, ""),
  );
  const [problems, setProblems] = useState({});
  const [result, setResult] = useState({ state: "idle", order: null, error: "" });
  const looked = useRef("");

  async function lookUp(refText = ref, phoneText = phone) {
    const number = refText.trim();
    const tel = telNumber(phoneText);
    const found = {
      ref: number ? "" : "Write the order number from your message.",
      phone: tel ? "" : "Write the phone number you ordered with.",
    };
    setProblems(found);
    if (found.ref || found.phone) return;
    setResult({ state: "looking", order: null, error: "" });
    const answer = await askShop(
      `/public/orders/${encodeURIComponent(number)}?phone=${encodeURIComponent(tel)}`,
    );
    if (answer.ok && answer.data?.order) {
      setResult({ state: "found", order: answer.data.order, error: "" });
    } else if (answer.status === 404) {
      setResult({
        state: "missing",
        order: null,
        error: "We could not find an order with that number and phone. Check both against your message.",
      });
    } else {
      setResult({ state: "missing", order: null, error: answer.error });
    }
  }

  // From the link after checkout, the order is looked up as soon as the page is running, once. The address is
  // followed, not only read at the first draw: a link inside the app opens this page before the address has
  // reached it, so the boxes started empty and nothing was looked up (only a page loaded whole worked).
  useEffect(() => {
    const wanted = new URLSearchParams(String(url).split("?")[1] || "");
    const number = wanted.get("ref") || "";
    const typed = (wanted.get("phone") || "").replace(/^\+?254/, "").replace(/^0/, "");
    if (!number || !typed || looked.current === `${number}|${typed}`) return;
    looked.current = `${number}|${typed}`;
    setRef(number);
    setPhone(typed);
    lookUp(number, typed);
  }, [url]);

  const order = result.order;
  const branch = order ? shop.branches.find((item) => item.code === order.store?.code) || null : null;

  return (
    <div className="track-page">
      <PageHead
        eyebrow="Track an order"
        title="Where is my order?"
        titleId="track-title"
        crumbLabel="Track an order"
      >
        The order number is in the message we sent when you ordered. Use the phone number you ordered with.
      </PageHead>

      <section className="page-body" aria-labelledby="track-title">
        <div className="wrap track-in">
          {account.status === "in" ? <Orders shop={shop} /> : null}
          <form
            className="panel track-form"
            onSubmit={(event) => {
              event.preventDefault();
              lookUp();
            }}
            noValidate
            aria-label="Find your order"
          >
            <TextField
              id={`${ids}-ref`}
              label="Order number"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={ref}
              onChange={(event) => setRef(event.target.value)}
              error={problems.ref}
            />
            <TextField
              id={`${ids}-phone`}
              label="Phone number"
              prefix="+254"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="712 345 678"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              error={problems.phone}
            />
            <button className="btn btn-pine" type="submit" disabled={result.state === "looking"}>
              {result.state === "looking" ? "Looking…" : "Find my order"}
              {result.state === "looking" ? null : <Icon name="arrow-right" />}
            </button>
          </form>

          <div className="track-result" aria-live="polite">
            {result.state === "found" && order ? <OrderStatus order={order} branch={branch} /> : null}
            {result.state === "missing" ? (
              <p className="form-error" role="alert">
                <Icon name="alert" />
                <span>{result.error}</span>
              </p>
            ) : null}
            {result.state === "idle" || result.state === "missing" ? (
              <div className="panel track-help">
                <h2 className="panel-h">No message?</h2>
                <p>Ask the studio.</p>
                <ul>
                  {shop.branches.map((item) =>
                    item.telHref ? (
                      <li key={item.code}>
                        <span>
                          {item.name}, {item.town}
                        </span>
                        <a className="btn btn-line" href={item.telHref}>
                          <Icon name="phone" />
                          <span className="nowrap">{item.phone}</span>
                        </a>
                      </li>
                    ) : null,
                  )}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
