/**
 * The account's other pages, each one short form:
 *
 *   /account/create            CreateAccount   name, email, phone, password; or Google
 *   /account/verify-email      VerifyEmail     the link in RegEx's welcome email (?token=); a new link when it has expired
 *   /account/forgot-password   ForgotPassword  an email address, for a link to choose a new password
 *   /account/reset-password    ResetPassword   that link (?token=): the new password
 *
 * RegEx answers the same way whether or not an address has an account
 * ("If the address can be registered…"), so these pages do too: they never
 * say whether someone has an account here.
 *
 * Signing up, asking for a new password and asking for a new confirmation link
 * are what a robot would hammer, so when the shop has Cloudflare Turnstile on
 * in RegEx, those three forms carry its
 * check (as the Wellness storefront does): the form waits for the token, sends
 * it as `turnstile_token`, and draws a fresh check after every try, since a
 * token works once. With the settings unread the form waits; when they cannot
 * be read it says so rather than sending something RegEx may refuse.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useAccount } from "../app/account.jsx";
import { useRouter } from "../app/router.jsx";
import { useSecurityConfig } from "../app/security.js";
import GoogleButton from "../components/GoogleButton.jsx";
import Icon from "../components/Icon.jsx";
import PageHead from "../components/PageHead.jsx";
import TextField from "../components/TextField.jsx";
import Turnstile from "../components/Turnstile.jsx";
import { telNumber } from "../shared/branches.mjs";
import { buildAccountLink, buildForgotPasswordLink, buildPolicyLink } from "../shared/routes.mjs";
import { sendToShop } from "./sendToShop.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// RegEx's rule: 10 to 72 bytes.
const MIN_PASSWORD = 10;

function passwordProblem(password) {
  const bytes = new TextEncoder().encode(password).length;
  if (bytes < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (bytes > 72) return "That password is too long. Use up to 72 characters.";
  return "";
}

function tokenFrom(url) {
  return new URLSearchParams(String(url).split("?")[1] || "").get("token") || "";
}

function Notice({ kind = "ok", children }) {
  return (
    <p className={kind === "ok" ? "form-ok" : "form-error"} role={kind === "ok" ? "status" : "alert"}>
      <Icon name={kind === "ok" ? "check" : "alert"} />
      <span>{children}</span>
    </p>
  );
}

function Shell({ eyebrow = "Your account", title, lede, children }) {
  return (
    <div className="account-page">
      <PageHead eyebrow={eyebrow} title={title} titleId="account-title" crumbLabel="Account">
        {lede}
      </PageHead>
      <section className="page-body" aria-labelledby="account-title">
        <div className="wrap">
          <div className="panel account-form account-narrow">{children}</div>
        </div>
      </section>
    </div>
  );
}

/**
 * The robot check for one form: { needed, ready, problem, field, spent() }.
 * `field` is the widget (null when the shop does not use Turnstile); `spent()`
 * is called after each try, for a fresh one.
 */
function useRobotCheck(action) {
  const security = useSecurityConfig();
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const needed = security.turnstileEnabled;
  return {
    needed,
    token,
    // Sending is held until the settings are known, and refused when they cannot be read.
    blocked: security.loading || Boolean(security.error),
    unreadable: Boolean(security.error),
    field: needed ? <Turnstile key={attempt} siteKey={security.turnstileSiteKey} action={action} onToken={setToken} /> : null,
    spent() {
      if (!needed) return;
      setToken("");
      setAttempt((value) => value + 1);
    },
  };
}

const ROBOT_PROBLEM = "Tick the check box to show you are not a robot, then try again.";
const SETTINGS_UNREADABLE = "This form is not available just now. Please try again in a moment.";

function ShowPassword({ checked, onChange }) {
  return (
    <label className="check-line">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>Show password</span>
    </label>
  );
}

/* ------------------------------------------------------------------ */

export function CreateAccount() {
  const account = useAccount();
  const router = useRouter();
  const ids = useId();
  const [values, setValues] = useState({ name: "", email: "", phone: "", password: "" });
  const [show, setShow] = useState(false);
  const [problems, setProblems] = useState({});
  const [state, setState] = useState({ sending: false, error: "", sentTo: "" });
  const robot = useRobotCheck("public_customer_register");
  const set = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));

  // Ticked: the reminder to tick it goes.
  useEffect(() => {
    if (robot.token) setProblems((current) => (current.robot ? { ...current, robot: "" } : current));
  }, [robot.token]);

  // Signed in already (or just now, with Google): the account page is the place.
  useEffect(() => {
    if (account.status === "in") router.go(buildAccountLink(), { replace: true });
  }, [account.status]);

  async function submit(event) {
    event.preventDefault();
    const tel = values.phone.trim() ? telNumber(values.phone) : "";
    const found = {
      name: values.name.trim() ? "" : "Write your full name.",
      email: EMAIL.test(values.email.trim()) ? "" : "Write an email address you can open now: we send a link to it.",
      phone: values.phone.trim() && !tel ? "Write a Kenyan mobile number, such as 712 345 678." : "",
      password: passwordProblem(values.password),
      robot: robot.needed && !robot.token ? ROBOT_PROBLEM : "",
    };
    setProblems(found);
    if (Object.values(found).some(Boolean) || robot.blocked) return;
    setState({ sending: true, error: "", sentTo: "" });
    const answer = await account.register({
      full_name: values.name.trim(),
      email: values.email.trim(),
      phone: tel || undefined,
      password: values.password,
      ...(robot.needed ? { turnstile_token: robot.token } : {}),
    });
    robot.spent();
    if (answer.ok) setState({ sending: false, error: "", sentTo: values.email.trim() });
    else setState({ sending: false, error: answer.error, sentTo: "" });
  }

  async function withGoogle(credential) {
    setState({ sending: true, error: "", sentTo: "" });
    const answer = await account.signInWithGoogle(credential);
    if (!answer.ok) setState({ sending: false, error: answer.error || "Google sign-up did not go through. Please try again.", sentTo: "" });
  }

  if (state.sentTo) {
    return (
      <Shell title="Check your email" lede="One more step, and your account is ready.">
        <Notice>
          We sent a link to <strong>{state.sentTo}</strong>. Open it to switch your account on, then sign in.
        </Notice>
        <p className="muted">
          No email after a few minutes? Look in spam or promotions. Still nothing? Check the address and fill in the form again:
          we send a new link.
        </p>
        <div className="es-acts">
          <a className="btn btn-pine" href={buildAccountLink()}>
            Go to sign in
            <Icon name="arrow-right" />
          </a>
          <button className="btn btn-line" type="button" onClick={() => setState({ sending: false, error: "", sentTo: "" })}>
            Change the email address
          </button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Create an account" lede="Keep your orders in one place and check out faster. It takes a minute.">
      <form onSubmit={submit} noValidate aria-label="Create an account" className="account-fields">
        <TextField id={`${ids}-name`} label="Full name" autoComplete="name" value={values.name} onChange={set("name")} error={problems.name} />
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
          hint="You sign in with it, and we send a link to it to switch the account on."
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
          onChange={set("phone")}
          error={problems.phone}
          hint="So the studio can call you about an order."
        />
        <TextField
          id={`${ids}-password`}
          label="Password"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={values.password}
          onChange={set("password")}
          error={problems.password}
          hint={`At least ${MIN_PASSWORD} characters.`}
        />
        <ShowPassword checked={show} onChange={setShow} />
        <p className="account-terms">
          By creating an account you agree to our <a href={buildPolicyLink("terms")}>terms and conditions</a> and{" "}
          <a href={buildPolicyLink("privacy")}>privacy policy</a>.
        </p>
        {robot.field}
        {problems.robot ? <p className="tf-error">{problems.robot}</p> : null}
        {robot.unreadable ? <Notice kind="error">{SETTINGS_UNREADABLE}</Notice> : null}
        {state.error ? <Notice kind="error">{state.error}</Notice> : null}
        <button className="btn btn-pine btn-wide" type="submit" disabled={state.sending || robot.blocked}>
          {state.sending ? "Creating your account…" : "Create my account"}
        </button>
      </form>
      <GoogleButton text="signup_with" onCredential={withGoogle} />
      <p className="account-switch">
        Have an account? <a href={buildAccountLink()}>Sign in</a>
      </p>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */

export function VerifyEmail() {
  const { url } = useRouter();
  const [state, setState] = useState({ state: "checking", error: "" });
  const asked = useRef("");

  useEffect(() => {
    const token = tokenFrom(url);
    if (!token) {
      setState({ state: "failed", error: "This link is missing its code. Open the link in the email again." });
      return;
    }
    if (asked.current === token) return;
    asked.current = token;
    sendToShop("/public/customers/verify-email", { token }).then((answer) => {
      setState(answer.ok ? { state: "done", error: "" } : { state: "failed", error: answer.error });
    });
  }, [url]);

  return (
    <Shell title="Confirm your email" lede="The last step before you can sign in.">
      {state.state === "checking" ? <p className="muted">Confirming…</p> : null}
      {state.state === "done" ? (
        <>
          <Notice>Your email is confirmed and your account is on.</Notice>
          <a className="btn btn-pine" href={`${buildAccountLink()}?verified=1`}>
            Sign in
            <Icon name="arrow-right" />
          </a>
        </>
      ) : null}
      {state.state === "failed" ? (
        <>
          <Notice kind="error">{state.error || "This link has expired or was already used."}</Notice>
          <p className="muted">A link works once, for a limited time. If you already used it, just sign in. Otherwise we can email you a new one.</p>
          <ResendLink />
          <a className="btn btn-line" href={buildAccountLink()}>
            Go to sign in
          </a>
        </>
      ) : null}
    </Shell>
  );
}

/**
 * A new confirmation link (POST /public/customers/resend-verification), behind the shop's robot check as on
 * Wellness. RegEx answers the same whether or not the address has an account waiting, and so does this.
 */
function ResendLink() {
  const ids = useId();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState("");
  const [state, setState] = useState({ sending: false, error: "", sentTo: "" });
  const robot = useRobotCheck("public_customer_resend");

  useEffect(() => {
    if (robot.token) setProblem("");
  }, [robot.token]);

  async function submit(event) {
    event.preventDefault();
    const address = email.trim();
    const found = !EMAIL.test(address) ? "Write the email address you signed up with." : robot.needed && !robot.token ? ROBOT_PROBLEM : "";
    setProblem(found);
    if (found || robot.blocked) return;
    setState({ sending: true, error: "", sentTo: "" });
    const answer = await sendToShop("/public/customers/resend-verification", {
      email: address,
      ...(robot.needed ? { turnstile_token: robot.token } : {}),
    });
    robot.spent();
    setState(answer.ok ? { sending: false, error: "", sentTo: address } : { sending: false, error: answer.error, sentTo: "" });
  }

  if (state.sentTo) {
    return (
      <Notice>
        If <strong>{state.sentTo}</strong> has an account waiting to be confirmed, a new link is on its way. Look in spam or promotions
        too.
      </Notice>
    );
  }
  return (
    <form onSubmit={submit} noValidate aria-label="Email me a new link" className="account-fields">
      <TextField
        id={`${ids}-email`}
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={problem && problem !== ROBOT_PROBLEM ? problem : ""}
      />
      {robot.field}
      {problem === ROBOT_PROBLEM ? <p className="tf-error">{problem}</p> : null}
      {robot.unreadable ? <Notice kind="error">{SETTINGS_UNREADABLE}</Notice> : null}
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      <button className="btn btn-pine btn-wide" type="submit" disabled={state.sending || robot.blocked}>
        {state.sending ? "Sending…" : "Email me a new link"}
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ */

export function ForgotPassword() {
  const ids = useId();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState("");
  const [robotProblem, setRobotProblem] = useState("");
  const [state, setState] = useState({ sending: false, error: "", sentTo: "" });
  const robot = useRobotCheck("public_customer_forgot_password");

  useEffect(() => {
    if (robot.token) setRobotProblem("");
  }, [robot.token]);

  async function submit(event) {
    event.preventDefault();
    const address = email.trim();
    setProblem(EMAIL.test(address) ? "" : "Write the email address you signed up with.");
    setRobotProblem(robot.needed && !robot.token ? ROBOT_PROBLEM : "");
    if (!EMAIL.test(address) || (robot.needed && !robot.token) || robot.blocked) return;
    setState({ sending: true, error: "", sentTo: "" });
    const answer = await sendToShop("/public/customers/forgot-password", {
      email: address,
      ...(robot.needed ? { turnstile_token: robot.token } : {}),
    });
    robot.spent();
    setState(answer.ok ? { sending: false, error: "", sentTo: address } : { sending: false, error: answer.error, sentTo: "" });
  }

  return (
    <Shell title="Choose a new password" lede="We email you a link to choose a new one.">
      {state.sentTo ? (
        <>
          <Notice>
            If <strong>{state.sentTo}</strong> has an account here, a link to choose a new password is on its way. It works once, for a
            limited time.
          </Notice>
          <p className="muted">No email after a few minutes? Look in spam or promotions.</p>
          <a className="btn btn-line" href={buildAccountLink()}>
            Back to sign in
          </a>
        </>
      ) : (
        <form onSubmit={submit} noValidate aria-label="Email me a link" className="account-fields">
          <TextField
            id={`${ids}-email`}
            label="Email address"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={problem}
          />
          {robot.field}
          {robotProblem ? <p className="tf-error">{robotProblem}</p> : null}
          {robot.unreadable ? <Notice kind="error">{SETTINGS_UNREADABLE}</Notice> : null}
          {state.error ? <Notice kind="error">{state.error}</Notice> : null}
          <button className="btn btn-pine btn-wide" type="submit" disabled={state.sending || robot.blocked}>
            {state.sending ? "Sending…" : "Email me a link"}
          </button>
          <p className="account-switch">
            Remembered it? <a href={buildAccountLink()}>Sign in</a>
          </p>
        </form>
      )}
    </Shell>
  );
}

/* ------------------------------------------------------------------ */

export function ResetPassword() {
  const { url } = useRouter();
  const ids = useId();
  const token = tokenFrom(url);
  const [values, setValues] = useState({ password: "", again: "" });
  const [show, setShow] = useState(false);
  const [problems, setProblems] = useState({});
  const [state, setState] = useState({ sending: false, error: "", done: false });

  async function submit(event) {
    event.preventDefault();
    const found = {
      password: passwordProblem(values.password),
      again: values.again === values.password ? "" : "The two passwords are not the same.",
    };
    setProblems(found);
    if (found.password || found.again) return;
    setState({ sending: true, error: "", done: false });
    const answer = await sendToShop("/public/customers/reset-password", { token, password: values.password });
    setState({ sending: false, error: answer.ok ? "" : answer.error, done: answer.ok });
  }

  if (!token) {
    return (
      <Shell title="Choose a new password" lede="This page opens from the link we email you.">
        <Notice kind="error">This link is missing its code. Open the link in the email again, or ask for a new one.</Notice>
        <a className="btn btn-line" href={buildForgotPasswordLink()}>
          Email me a new link
        </a>
      </Shell>
    );
  }

  return (
    <Shell title="Choose a new password" lede="Then sign in with it.">
      {state.done ? (
        <>
          <Notice>Your password is changed. Every other sign-in on this account has been signed out.</Notice>
          <a className="btn btn-pine" href={buildAccountLink()}>
            Sign in
            <Icon name="arrow-right" />
          </a>
        </>
      ) : (
        <form onSubmit={submit} noValidate aria-label="Choose a new password" className="account-fields">
          <TextField
            id={`${ids}-password`}
            label="New password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))}
            error={problems.password}
            hint={`At least ${MIN_PASSWORD} characters.`}
          />
          <TextField
            id={`${ids}-again`}
            label="The new password again"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={values.again}
            onChange={(event) => setValues((current) => ({ ...current, again: event.target.value }))}
            error={problems.again}
          />
          <ShowPassword checked={show} onChange={setShow} />
          {state.error ? (
            <>
              <Notice kind="error">{state.error}</Notice>
              {/invalid|expired|used/i.test(state.error) ? (
                <a href={buildForgotPasswordLink()}>Email me a new link</a>
              ) : null}
            </>
          ) : null}
          <button className="btn btn-pine btn-wide" type="submit" disabled={state.sending}>
            {state.sending ? "Saving…" : "Save my new password"}
          </button>
        </form>
      )}
    </Shell>
  );
}
