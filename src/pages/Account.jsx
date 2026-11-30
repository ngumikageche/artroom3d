/**
 * Your account (/account).
 *
 * Signed out: sign in with an email and password, or with Google; links to
 * create an account and to choose a new password, and a guest's way to follow
 * an order, which needs no account.
 *
 * Signed in: the orders placed while signed in (GET /public/customers/orders),
 * each opening to where it stands; the name and phone on the account, which
 * checkout fills in; and signing out. The email is what the account is known
 * and recovered by, so it is shown, not changed here.
 */
import { useEffect, useId, useState } from "react";
import { firstName, localPhone, useAccount } from "../app/account.jsx";
import { useRouter } from "../app/router.jsx";
import { useShop } from "../app/shop.jsx";
import GoogleButton from "../components/GoogleButton.jsx";
import Icon from "../components/Icon.jsx";
import OrderStatus from "../components/OrderStatus.jsx";
import PageHead from "../components/PageHead.jsx";
import TextField from "../components/TextField.jsx";
import { telNumber } from "../shared/branches.mjs";
import { priceText } from "../shared/cards.mjs";
import {
  buildCreateAccountLink,
  buildForgotPasswordLink,
  buildProductsLink,
  buildTrackOrderLink,
  nextPage,
} from "../shared/routes.mjs";
import { postedOn } from "./postedOn.js";
import { askShop } from "./sendToShop.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


export default function Account() {
  const account = useAccount();
  if (account.status === "in") return <SignedIn />;
  // Not known yet (the server's page, and the moment before the browser has
  // asked): neither the form nor the account, so a signed-in customer is not
  // shown the sign-in form first. A visitor who never signed in is "out" at once.
  if (account.status === "unknown") return <Opening />;
  return <SignedOut />;
}

function Opening() {
  return (
    <div className="account-page">
      <PageHead eyebrow="Your account" title="Your account" titleId="account-title" crumbLabel="Account">
        One moment…
      </PageHead>
      <section className="page-body" aria-labelledby="account-title">
        <div className="wrap">
          <p className="panel muted account-opening" role="status">
            Opening your account…
          </p>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SignedOut() {
  const account = useAccount();
  const ids = useId();
  const router = useRouter();
  const { url } = router;
  const [values, setValues] = useState({ email: "", password: "" });
  const [show, setShow] = useState(false);
  const [problems, setProblems] = useState({});
  const [state, setState] = useState({ sending: false, error: "" });
  const verified = /[?&]verified=1/.test(String(url));

  const set = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    const found = {
      email: EMAIL.test(values.email.trim()) ? "" : "Write the email address you signed up with.",
      password: values.password ? "" : "Write your password.",
    };
    setProblems(found);
    if (found.email || found.password) return;
    setState({ sending: true, error: "" });
    const answer = await account.signIn(values.email, values.password);
    if (answer.ok) {
      if (nextPage(url)) router.go(nextPage(url), { replace: true });
      return;
    }
    setState({ sending: false, error: signInError(answer) });
  }

  async function withGoogle(credential) {
    setState({ sending: true, error: "" });
    const answer = await account.signInWithGoogle(credential);
    if (answer.ok && nextPage(url)) router.go(nextPage(url), { replace: true });
    if (!answer.ok) setState({ sending: false, error: answer.error || "Google sign-in did not go through. Please try again." });
  }

  return (
    <div className="account-page">
      <PageHead eyebrow="Your account" title="Sign in" titleId="account-title" crumbLabel="Account">
        See your orders and check out faster. You can still order without an account.
      </PageHead>
      <section className="page-body" aria-labelledby="account-title">
        <div className="wrap account-in">
          <div className="panel account-form">
            {verified ? (
              <p className="form-ok" role="status">
                <Icon name="check" />
                <span>Your email is confirmed. Sign in to start.</span>
              </p>
            ) : null}
            {account.status === "error" ? (
              <p className="form-error" role="alert">
                <Icon name="alert" />
                <span>We could not open your account just now. Please try again in a moment.</span>
              </p>
            ) : null}
            <form onSubmit={submit} noValidate aria-label="Sign in" className="account-fields">
              <TextField
                id={`${ids}-email`}
                label="Email address"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={values.email}
                onChange={set("email")}
                error={problems.email}
              />
              <TextField
                id={`${ids}-password`}
                label="Password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                value={values.password}
                onChange={set("password")}
                error={problems.password}
              />
              <div className="account-row">
                <label className="check-line">
                  <input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} />
                  <span>Show password</span>
                </label>
                <a href={buildForgotPasswordLink()}>Forgot your password?</a>
              </div>
              {state.error ? (
                <p className="form-error" role="alert">
                  <Icon name="alert" />
                  <span>{state.error}</span>
                </p>
              ) : null}
              <button className="btn btn-pine btn-wide" type="submit" disabled={state.sending}>
                {state.sending ? "Signing in…" : "Sign in"}
              </button>
            </form>
            <GoogleButton text="signin_with" onCredential={withGoogle} />
            <p className="account-switch">
              New here? <a href={buildCreateAccountLink()}>Create an account</a>
            </p>
          </div>

          <aside className="panel account-guest" aria-labelledby={`${ids}-guest`}>
            <span className="es-mark" aria-hidden="true">
              <Icon name="bag" />
            </span>
            <h2 className="panel-h" id={`${ids}-guest`}>
              Ordered without an account?
            </h2>
            <p>Follow it with the order number from our message and the phone you ordered with.</p>
            <div className="es-acts">
              <a className="btn btn-line" href={buildTrackOrderLink()}>
                <Icon name="bag" />
                Track an order
              </a>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

/** RegEx's refusal, in the words a customer can act on. */
function signInError(answer) {
  if (answer.status === 401) return "That email and password do not match. Check both, or choose a new password.";
  if (answer.status === 403 && /verify/i.test(answer.error)) {
    return "Confirm your email first: open the link we sent when you created the account. No email? Create the account again with the same address and we will send a new link.";
  }
  if (answer.status === 403) return answer.error || "This account is not active. Please call the studio.";
  return answer.error;
}

/* ------------------------------------------------------------------ */

function SignedIn() {
  const account = useAccount();
  const shop = useShop();
  const customer = account.customer || {};
  const name = firstName(customer);
  const [leaving, setLeaving] = useState(false);

  return (
    <div className="account-page">
      <PageHead eyebrow="Your account" title={name ? `Hello, ${name}` : "Your account"} titleId="account-title" crumbLabel="Account">
        Signed in as <strong>{customer.email}</strong>. Orders you place while signed in are kept here.
      </PageHead>
      <section className="page-body" aria-labelledby="account-title">
        <div className="wrap account-in">
          <Orders shop={shop} />
          <div className="account-side">
            <Details />
            <div className="panel account-out">
              <h2 className="panel-h">Not you?</h2>
              <p>Sign out on a computer or phone other people use.</p>
              <button
                className="btn btn-line"
                type="button"
                disabled={leaving}
                onClick={async () => {
                  setLeaving(true);
                  await account.signOut();
                  setLeaving(false);
                }}
              >
                <Icon name="arrow-right" />
                {leaving ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/** The signed-in customer's orders, each opening to where it stands; on /account and /track. */
export function Orders({ shop }) {
  const [result, setResult] = useState({ state: "loading", orders: [], error: "" });
  const [open, setOpen] = useState("");

  useEffect(() => {
    let cancelled = false;
    askShop("/public/customers/orders").then((answer) => {
      if (cancelled) return;
      if (answer.ok) setResult({ state: "ready", orders: Array.isArray(answer.data?.orders) ? answer.data.orders : [], error: "" });
      else setResult({ state: "failed", orders: [], error: answer.error });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="panel account-orders" aria-labelledby="account-orders-title">
      <h2 className="panel-h" id="account-orders-title">
        Your orders
      </h2>
      {result.state === "loading" ? <p className="muted">Looking for your orders…</p> : null}
      {result.state === "failed" ? (
        <p className="form-error" role="alert">
          <Icon name="alert" />
          <span>{result.error}</span>
        </p>
      ) : null}
      {result.state === "ready" && !result.orders.length ? (
        <div className="account-empty">
          <p>No orders on this account yet. Orders you place while signed in will show here.</p>
          <a className="btn btn-pine" href={buildProductsLink()}>
            Start shopping
            <Icon name="arrow-right" />
          </a>
        </div>
      ) : null}
      {result.orders.length ? (
        <ul className="order-list">
          {result.orders.map((order) => {
            const ref = String(order.tracking_number || order.id || "");
            const branch = shop.branches.find((item) => item.code === order.store?.code) || null;
            const shown = open === ref;
            const count = Number(order.item_count) || 0;
            return (
              <li key={ref} className={shown ? "is-open" : undefined}>
                <button className="order-row" type="button" aria-expanded={shown} onClick={() => setOpen(shown ? "" : ref)}>
                  <span className="or-main">
                    <strong className="nowrap">{ref}</strong>
                    <span className="muted">
                      {[postedOn(order.date), count ? `${count} ${count === 1 ? "item" : "items"}` : "", branch ? branch.name : ""].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="or-side">
                    <span className={order.status === "cancelled" ? "or-status is-cancelled" : "or-status"}>{order.status_label || order.status}</span>
                    {order.total_amount ? <strong className="nowrap">{priceText(order.total_amount)}</strong> : null}
                  </span>
                  <Icon name="chevron-down" />
                </button>
                {shown ? <OrderStatus order={{ ...order, total: order.total ?? order.total_amount }} branch={branch} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function Details() {
  const account = useAccount();
  const ids = useId();
  const customer = account.customer || {};
  const [values, setValues] = useState({ name: customer.full_name || "", phone: localPhone(customer.phone) });
  const [problems, setProblems] = useState({});
  const [state, setState] = useState({ sending: false, error: "", saved: false });

  async function submit(event) {
    event.preventDefault();
    const tel = values.phone.trim() ? telNumber(values.phone) : "";
    const found = {
      name: values.name.trim() ? "" : "Write the name you want on your orders.",
      phone: values.phone.trim() && !tel ? "Write a Kenyan mobile number, such as 712 345 678." : "",
    };
    setProblems(found);
    if (found.name || found.phone) return;
    setState({ sending: true, error: "", saved: false });
    const answer = await account.saveDetails({ full_name: values.name.trim(), phone: tel || "" });
    setState({ sending: false, error: answer.ok ? "" : answer.error, saved: answer.ok });
  }

  return (
    <form className="panel account-details" onSubmit={submit} noValidate aria-labelledby={`${ids}-title`}>
      <h2 className="panel-h" id={`${ids}-title`}>
        Your details
      </h2>
      <p className="muted">Checkout fills these in for you.</p>
      <TextField
        id={`${ids}-name`}
        label="Full name"
        autoComplete="name"
        value={values.name}
        onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
        error={problems.name}
      />
      <TextField
        id={`${ids}-phone`}
        label="Phone number"
        optional
        prefix="+254"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="712 345 678"
        value={values.phone}
        onChange={(event) => setValues((current) => ({ ...current, phone: event.target.value }))}
        error={problems.phone}
      />
      <TextField
        id={`${ids}-email`}
        label="Email address"
        value={customer.email || ""}
        readOnly
        hint="You sign in with this address, so it cannot be changed here. Call the studio to change it."
      />
      {state.error ? (
        <p className="form-error" role="alert">
          <Icon name="alert" />
          <span>{state.error}</span>
        </p>
      ) : null}
      {state.saved ? (
        <p className="form-ok" role="status">
          <Icon name="check" />
          <span>Saved.</span>
        </p>
      ) : null}
      <button className="btn btn-pine" type="submit" disabled={state.sending}>
        {state.sending ? "Saving…" : "Save my details"}
      </button>
    </form>
  );
}
