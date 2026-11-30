/**
 * Checkout (/checkout), as board v2 draws it: collect at this address's
 * pharmacy (the address decides it; there is no pharmacy to choose) or, when
 * the shop has switched delivery pricing on in RegEx, have it delivered: the
 * area (one of the shop's priced places, or any other) or the phone's
 * location, and directions for the rider, priced by POST
 * /public/delivery/quote and added to the total. RegEx prices it again from
 * its own settings when the order is placed; the quote is only what the
 * customer is shown. Then who it is for, and how to pay that pharmacy, with
 * the order beside it. The order goes to POST /public/orders/checkout with
 * this address's branch; then the cart is emptied
 * and OrderPlaced shows the order's number and the till, and, for "Pay with
 * M-Pesa", asks POST /public/payment-prompt to send the prompt (again on
 * request). A refusal shows the shop's own sentence, naming the pharmacy
 * when it is about stock or the branch.
 *
 * When the shop has Cloudflare Turnstile on (RegEx's checkout settings say
 * so), RegEx sends a prompt only with a fresh token from its check, as on the
 * Wellness storefront: the check is shown where the prompt would be, the
 * prompt goes as soon as it is ticked, and asking again needs a new tick.
 */
import { useEffect, useId, useState } from "react";
import { firstName, localPhone, useAccount } from "../app/account.jsx";
import { useShop } from "../app/shop.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import Mpesa from "../components/Mpesa.jsx";
import OrderPlaced from "../components/OrderPlaced.jsx";
import OrderSummary from "../components/OrderSummary.jsx";
import PageHead from "../components/PageHead.jsx";
import PayTill from "../components/PayTill.jsx";
import TextField from "../components/TextField.jsx";
import Turnstile from "../components/Turnstile.jsx";
import { telNumber } from "../shared/branches.mjs";
import { priceText } from "../shared/cards.mjs";
import { productForLine } from "../shared/pieces.mjs";
import { buildAccountLink, buildCartLink, buildProductsLink, buildTrackOrderLink } from "../shared/routes.mjs";
import { lineStock } from "./basketNotes.js";
import { sendToShop } from "./sendToShop.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOT_TAKING = "The studio is not taking orders on the website just now. Please call or WhatsApp us.";

/** The shop's refusal as the customer reads it: its own sentence, with the pharmacy named where it matters. */
function refusalText(answer, branch) {
  const code = answer.data?.code || answer.data?.error;
  const where = branch ? `${branch.name}, ${branch.town}` : "the studio";
  if (code === "insufficient_stock") return `Not enough in stock at ${where}: ${answer.error}`;
  if (code === "store_required" || code === "store_unavailable") return NOT_TAKING;
  if (code === "pieces_not_sold") return "This is sold in whole packs only.";
  // RegEx found the same items ordered from this phone number minutes ago: a second tap, or a resend after a
  // dropped connection, so the first order is already in.
  if (code === "duplicate_order") {
    return "This same order was placed from this phone number a few minutes ago, so it is already with the studio. To order the same again, wait a few minutes or change something in your cart.";
  }
  return answer.error;
}

export default function Checkout() {
  const shop = useShop();
  const ids = useId();
  const [ready, setReady] = useState(false);
  const [values, setValues] = useState({ name: "", phone: "", email: "", note: "" });
  const [problems, setProblems] = useState({});
  const [method, setMethod] = useState("stk");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState("");
  const [switchKey, setSwitchKey] = useState("");
  const [placed, setPlaced] = useState(null);
  const [prompt, setPrompt] = useState({ state: "idle", error: "" });
  const promptKey = shop.checkoutConfig?.turnstile_enabled ? String(shop.checkoutConfig?.turnstile_site_key || "") : "";
  const [promptToken, setPromptToken] = useState("");
  const [promptAttempt, setPromptAttempt] = useState(0);
  // Delivery, as the shop prices it in RegEx: offered only once its pricing is on.
  const [delivery, setDelivery] = useState({ offered: false, places: [] });
  const [getIt, setGetIt] = useState("pickup");
  const [where, setWhere] = useState({ place: "", address: "", latitude: null, longitude: null });
  const [quote, setQuote] = useState({ state: "idle", fee: 0, message: "", deliverable: true, confirm: false });

  useEffect(() => {
    setReady(true);
    sendToShop("/public/delivery/quote", {}).then((answer) => {
      const first = answer.ok ? answer.data?.quote : null;
      if (first?.enabled) setDelivery({ offered: true, places: Array.isArray(first.known_landmarks) ? first.known_landmarks : [] });
    });
  }, []);

  // The fee for the area or location given, asked again when either changes (after a pause in typing) or the
  // cart's total does, since the shop may deliver free above an amount.
  const goodsTotal = shop.basket.total;
  useEffect(() => {
    const located = where.latitude !== null;
    if (getIt !== "delivery" || (!where.place.trim() && !located)) {
      setQuote({ state: "idle", fee: 0, message: "", deliverable: true, confirm: false });
      return undefined;
    }
    setQuote((current) => ({ ...current, state: "asking" }));
    let live = true;
    const timer = setTimeout(async () => {
      const answer = await sendToShop("/public/delivery/quote", {
        landmark: where.place.trim() || null,
        ...(located ? { latitude: where.latitude, longitude: where.longitude } : {}),
        order_value: goodsTotal,
      });
      if (!live) return;
      const said = answer.data?.quote;
      setQuote(
        answer.ok && said
          ? { state: "ready", fee: Number(said.fee) || 0, message: said.message || "", deliverable: said.deliverable !== false, confirm: Boolean(said.needs_confirmation) }
          : { state: "failed", fee: 0, message: answer.error, deliverable: true, confirm: true },
      );
    }, 500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [getIt, where.place, where.latitude, where.longitude, goodsTotal]);

  // Signed in: the account's name, phone and email, where the boxes are still empty.
  const account = useAccount();
  const customer = account.status === "in" ? account.customer : null;
  useEffect(() => {
    if (!customer) return;
    setValues((current) => ({
      ...current,
      name: current.name || customer.full_name || "",
      phone: current.phone || localPhone(customer.phone),
      email: current.email || customer.email || "",
    }));
  }, [customer]);

  const branch = shop.collect;
  const delivering = getIt === "delivery";
  const fee = delivering ? quote.fee : 0;
  const totalText = priceText(goodsTotal + fee) || shop.basket.totalText;
  const feeText = !delivering ? "" : quote.state === "asking" ? "Working it out…" : quote.state === "idle" ? "Add your area" : !quote.deliverable ? "Not available" : fee ? priceText(fee) : quote.confirm ? "Confirmed by the pharmacy" : "Free";
  const canPrompt = Boolean(branch?.mpesa?.prompt);
  const payBy = canPrompt ? method : "paybill";
  const lines = shop.basket.lines.map((line) => ({
    ...line,
    note: lineStock(productForLine(line), shop.branches, shop.collectAt).text || null,
  }));
  const count = shop.basket.count;
  const set = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const setPlace = (key) => (event) => setWhere((current) => ({ ...current, [key]: event.target.value }));

  function shareLocation() {
    if (!navigator.geolocation) {
      setProblems((current) => ({ ...current, place: "This phone cannot share its location here. Write your area instead." }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setWhere((current) => ({ ...current, latitude: coords.latitude, longitude: coords.longitude }));
        setProblems((current) => ({ ...current, place: "" }));
      },
      () => setProblems((current) => ({ ...current, place: "Your location was not shared. Write your area instead." })),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function askForPrompt(order, token = "") {
    if (promptKey && !token) {
      setPrompt((current) => ({ ...current, state: current.state === "idle" ? "check" : current.state }));
      return;
    }
    setPrompt({ state: "sending", error: "" });
    const answer = await sendToShop("/public/payment-prompt", {
      order: order.trackingNumber,
      phone: order.phone,
      ...(promptKey ? { turnstile_token: token } : {}),
    });
    if (promptKey) {
      // Spent: the next ask needs a fresh check.
      setPromptToken("");
      setPromptAttempt((value) => value + 1);
    }
    setPrompt(answer.ok ? { state: "sent", error: "" } : { state: "failed", error: answer.error });
  }

  // The first prompt goes as soon as the check is ticked.
  useEffect(() => {
    if (placed && placed.method === "stk" && prompt.state === "check" && promptToken) askForPrompt(placed.order, promptToken);
  }, [placed, prompt.state, promptToken]);

  async function placeOrder(event) {
    event.preventDefault();
    const phone = telNumber(values.phone);
    const found = {
      name: values.name.trim() ? "" : "Write the name the order is for.",
      phone: phone ? "" : "Write a Kenyan mobile number, such as 0712 345 678.",
      email:
        !values.email.trim() || EMAIL.test(values.email.trim())
          ? ""
          : "Check the email address, or leave it out.",
      place: delivering && !where.place.trim() && where.latitude === null ? "Write your area, or share your location." : "",
      address: delivering && !where.address.trim() ? "Write where the rider should bring it: the building, street or gate." : "",
    };
    setProblems(found);
    if (Object.values(found).some(Boolean)) return;
    if (!branch) {
      setFailure(NOT_TAKING);
      return;
    }
    if (delivering && !quote.deliverable) {
      setFailure(quote.message || "The studio does not deliver there. Choose to collect instead.");
      return;
    }

    setSending(true);
    setFailure("");
    const answer = await sendToShop("/public/orders/checkout", {
      items: lines.map((line) => ({ product_id: line.product.id, quantity: line.quantity, unit: line.unit })),
      customer_name: values.name.trim(),
      customer_phone: phone,
      customer_email: values.email.trim() || null,
      notes: values.note.trim() || null,
      delivery: delivering
        ? {
            method: "delivery",
            landmark: where.place.trim() || null,
            ...(where.latitude !== null ? { latitude: where.latitude, longitude: where.longitude } : {}),
          }
        : { method: "pickup" },
      ...(delivering ? { delivery_address: where.address.trim(), customer_location: where.place.trim() || null } : {}),
      store: branch.code,
      checkout_method: payBy,
    });
    setSending(false);
    if (!answer.ok) {
      // A line sold in pieces that the shop sells only whole: name it, since the basket may hold several,
      // and offer to make it a pack.
      const refused = answer.data?.error === "pieces_not_sold" || answer.data?.code === "pieces_not_sold";
      const bad = refused ? lines.find((line) => line.unit === "piece" && String(line.product.id) === String(answer.data?.product_id)) : null;
      setFailure(bad ? `${bad.product.name} is sold in whole packs only.` : refusalText(answer, branch));
      setSwitchKey(bad ? bad.key : "");
      return;
    }

    const data = answer.data || {};
    const order = {
      trackingNumber: String(data.tracking_number || data.order_id || ""),
      totalText: priceText(data.total) || totalText,
      phone,
      account: data.paybill?.account || "",
    };
    // The order names its own branch; until RegEx sends it, the one it was placed for.
    const collectFrom = shop.branches.find((item) => item.code === data.store?.code) || branch;
    shop.emptyBasket();
    setPlaced({ order, branch: collectFrom, method: payBy, deliverTo: delivering ? where.address.trim() : "" });
    if (payBy === "stk") askForPrompt(order);
  }

  if (placed) {
    const track = new URLSearchParams({ ref: placed.order.trackingNumber, phone: placed.order.phone });
    return (
      <div className="checkout-page">
        <PageHead
          crumbs={[{ label: "Your cart", href: buildCartLink() }]}
          eyebrow="Checkout"
          title="Thank you"
          titleId="checkout-title"
          crumbLabel="Checkout"
        >
          Your order is in. Keep its number: it is how you follow it, and how the studio finds it.
        </PageHead>
        <section className="page-body" aria-labelledby="checkout-title">
          <div className="wrap">
            <OrderPlaced
              order={placed.order}
              branch={placed.branch}
              deliverTo={placed.deliverTo}
              method={placed.method}
              prompt={prompt}
              onPromptAgain={() => askForPrompt(placed.order, promptToken)}
              check={
                promptKey && prompt.state !== "sending" ? (
                  <Turnstile key={promptAttempt} siteKey={promptKey} action="public_payment_prompt" onToken={setPromptToken} />
                ) : null
              }
              checkReady={!promptKey || Boolean(promptToken)}
              trackHref={`${buildTrackOrderLink()}?${track.toString()}`}
            />
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <PageHead
        crumbs={[{ label: "Your cart", href: buildCartLink() }]}
        eyebrow="Checkout"
        title={delivery.offered ? "Collect or deliver, and pay" : "Collect and pay"}
        titleId="checkout-title"
        crumbLabel="Checkout"
      >
        Your order is packed at {branch ? `${branch.name}, ${branch.town}` : "the studio"}, and you pay its own till by <Mpesa />.
      </PageHead>

      <section className="page-body" aria-labelledby="checkout-title">
        <div className="wrap">
          {!ready ? (
            <p className="page-wait" role="status">
              Reading your cart…
            </p>
          ) : !lines.length ? (
            <EmptyState title="Your cart is empty" text="There is nothing to check out yet.">
              <a className="btn btn-pine" href={buildProductsLink()}>
                <Icon name="search" />
                Shop everything
              </a>
            </EmptyState>
          ) : (
            <div className="co-in">
              <form className="co-form" onSubmit={placeOrder} noValidate aria-label="Checkout">
                <fieldset className="panel co-step">
                  <legend className="panel-h">{delivery.offered ? "Collect or deliver" : "Where you collect"}</legend>
                  {delivery.offered ? (
                    <div className="co-pay" role="radiogroup" aria-label="Collect or deliver">
                      <label className={delivering ? "co-option" : "co-option on"}>
                        <input type="radio" name="get" value="pickup" checked={!delivering} onChange={() => setGetIt("pickup")} />
                        <span className="radio" aria-hidden="true" />
                        <span>
                          <b>Collect at {branch?.shortName || "the studio"}</b>
                          <small>{[branch?.address || branch?.place, branch?.town].filter(Boolean).join(", ")}. No delivery fee.</small>
                        </span>
                      </label>
                      <label className={delivering ? "co-option on" : "co-option"}>
                        <input type="radio" name="get" value="delivery" checked={delivering} onChange={() => setGetIt("delivery")} />
                        <span className="radio" aria-hidden="true" />
                        <span>
                          <b>Deliver to me</b>
                          <small>The fee depends on how far you are from the studio.</small>
                        </span>
                      </label>
                    </div>
                  ) : (
                    <p className="co-hint">
                      {count} {count === 1 ? "item" : "items"}, packed and collected at <b>{branch?.name || "the studio"}</b>
                      {branch?.town ? `, ${branch.town}` : ""}.
                    </p>
                  )}
                  {delivering ? (
                    <div className="form-grid co-deliver">
                      <TextField
                        id={`${ids}-place`}
                        label="Your area"
                        list={`${ids}-places`}
                        autoComplete="address-level2"
                        placeholder={delivery.places[0]?.name || "Estate, road or nearest landmark"}
                        value={where.place}
                        onChange={setPlace("place")}
                        hint={where.latitude !== null ? "Your location is shared, so the fee is measured from it." : "Pick from the list, or write it."}
                        error={problems.place}
                      />
                      <datalist id={`${ids}-places`}>
                        {delivery.places.map((item) => (
                          <option key={item.key || item.name} value={item.name} />
                        ))}
                      </datalist>
                      <button type="button" className="btn btn-line co-locate" onClick={shareLocation}>
                        <Icon name={where.latitude !== null ? "check" : "pin"} />
                        {where.latitude !== null ? "Location shared" : "Use my location"}
                      </button>
                      <TextField
                        id={`${ids}-address`}
                        label="Where the rider brings it"
                        autoComplete="street-address"
                        multiline
                        rows={2}
                        value={where.address}
                        onChange={setPlace("address")}
                        error={problems.address}
                      />
                      {quote.state !== "idle" ? (
                        <p className={quote.deliverable ? "co-hint co-fee" : "co-hint co-fee is-out"} role="status">
                          Delivery: <b>{feeText}</b>
                          {quote.message && quote.state !== "asking" ? <span> {quote.message}</span> : null}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </fieldset>

                <fieldset className="panel co-step">
                  <legend className="panel-h">{delivering ? "Who it is for" : "Who is collecting"}</legend>
                  {customer ? (
                    <p className="co-hint co-account">
                      <Icon name="user" />
                      <span>
                        Signed in{firstName(customer) ? ` as ${firstName(customer)}` : ""}. This order will be saved to your account.
                      </span>
                    </p>
                  ) : account.status === "out" ? (
                    <p className="co-hint co-account">
                      <Icon name="user" />
                      <span>
                        Have an account? <a href={`${buildAccountLink()}?next=${encodeURIComponent("/checkout")}`}>Sign in</a> to keep this order with your others. Or carry on as a guest.
                      </span>
                    </p>
                  ) : null}
                  <div className="form-grid">
                    <TextField
                      id={`${ids}-name`}
                      label="Name"
                      autoComplete="name"
                      value={values.name}
                      onChange={set("name")}
                      error={problems.name}
                    />
                    <TextField
                      id={`${ids}-phone`}
                      label="Phone number"
                      prefix="+254"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder="712 345 678"
                      value={values.phone}
                      onChange={set("phone")}
                      hint={
                        canPrompt
                          ? "The M-Pesa prompt comes to this number."
                          : "We let you know on this number when it is packed."
                      }
                      error={problems.phone}
                    />
                    <TextField
                      id={`${ids}-email`}
                      label="Email"
                      optional
                      type="email"
                      autoComplete="email"
                      value={values.email}
                      onChange={set("email")}
                      error={problems.email}
                    />
                    <TextField
                      id={`${ids}-note`}
                      label="A note for the studio"
                      optional
                      multiline
                      rows={3}
                      value={values.note}
                      onChange={set("note")}
                    />
                  </div>
                </fieldset>

                <fieldset className="panel co-step">
                  <legend className="panel-h">How you will pay</legend>
                  {canPrompt ? (
                    <div className="co-pay" role="radiogroup" aria-label="How you will pay">
                      <label className={payBy === "stk" ? "co-option on" : "co-option"}>
                        <input
                          type="radio"
                          name="pay"
                          value="stk"
                          checked={payBy === "stk"}
                          onChange={() => setMethod("stk")}
                        />
                        <span className="radio" aria-hidden="true" />
                        <span>
                          <b>
                            Pay with <Mpesa /> now
                          </b>
                          <small>A prompt comes to your phone. Enter your PIN and it is paid.</small>
                        </span>
                      </label>
                      <label className={payBy === "paybill" ? "co-option on" : "co-option"}>
                        <input
                          type="radio"
                          name="pay"
                          value="paybill"
                          checked={payBy === "paybill"}
                          onChange={() => setMethod("paybill")}
                        />
                        <span className="radio" aria-hidden="true" />
                        <span>
                          <b>Pay the till myself</b>
                          <small>
                            From your <Mpesa /> menu, after you order, with the details below.
                          </small>
                        </span>
                      </label>
                    </div>
                  ) : (
                    <p className="co-hint">
                      Pay {branch?.name || "the studio"} from your <Mpesa /> menu after you order:
                    </p>
                  )}
                  {payBy === "paybill" ? <PayTill branch={branch} /> : null}
                </fieldset>

                {failure ? (
                  <p className="form-error" role="alert">
                    <Icon name="alert" />
                    <span>{failure}</span>
                    {switchKey ? (
                      <button
                        type="button"
                        className="btn btn-line co-switch"
                        onClick={() => {
                          shop.switchToPack(switchKey);
                          setSwitchKey("");
                          setFailure("");
                        }}
                      >
                        Switch it to a whole pack
                      </button>
                    ) : null}
                  </p>
                ) : null}

                <div className="panel co-pay-row">
                  <p className="co-total">
                    To pay<b>{totalText}</b>
                  </p>
                  <button className="btn btn-pine co-go" type="submit" disabled={sending || (delivering && quote.state === "asking")}>
                    {sending ? (
                      "Placing your order…"
                    ) : payBy === "stk" ? (
                      <>
                        <span>
                          Pay with <Mpesa />
                        </span>
                        <Icon name="arrow-right" />
                      </>
                    ) : (
                      <>
                        Place order
                        <Icon name="arrow-right" />
                      </>
                    )}
                  </button>
                  <p className="co-after">
                    {payBy === "stk" ? (
                      <>
                        An <Mpesa /> prompt goes to your phone, and the money goes straight to{" "}
                        {branch ? `${branch.shortName}’s` : "the studio’s"} till.
                      </>
                    ) : (
                      <>
                        Pay {branch ? `${branch.shortName}’s` : "the studio’s"} till from your <Mpesa />{" "}
                        menu once the order is in.
                      </>
                    )}{" "}
                    We check every order before it is packed.
                  </p>
                </div>
              </form>

              <OrderSummary
                lines={lines}
                totalText={totalText}
                branch={branch}
                delivery={delivering ? { feeText, to: where.address.trim() || where.place.trim() } : null}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
