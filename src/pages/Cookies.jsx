/**
 * What this site keeps in your browser (/cookies). It sets no cookies of its
 * own: it keeps three things in this browser's storage for this address, your
 * pharmacy, your cart and your answer to the cookie question, and the shop's
 * visit statistics keep two more, only once you have allowed them. The answer
 * as it stands, and buttons to change it, open the page.
 */
import { useEffect, useState } from "react";
import { useShop } from "../app/shop.jsx";
import PageHead from "../components/PageHead.jsx";
import { CONSENT_EVENT, readConsent, saveConsent } from "../lib/analytics.js";

/** The visitor's answer, read in the browser (the server cannot know it), and the way to change it. */
function CookieChoice() {
  const [answer, setAnswer] = useState(undefined);

  useEffect(() => {
    setAnswer(readConsent());
    const changed = (event) => setAnswer(event.detail || readConsent());
    window.addEventListener(CONSENT_EVENT, changed);
    return () => window.removeEventListener(CONSENT_EVENT, changed);
  }, []);

  if (answer === undefined) return null;
  const allowed = Boolean(answer?.statistics);
  const said = !answer
    ? "You have not answered yet, so no visits are counted."
    : allowed
      ? "You allowed statistics: your visits are counted, without your name."
      : "You said no to statistics: your visits are not counted.";

  return (
    <div className="cookie-choice" role="group" aria-label="Your choice">
      <p aria-live="polite">
        <strong>Your choice. </strong>
        {said}
      </p>
      <div className="cookie-choice-buttons">
        {allowed ? null : (
          <button type="button" className="btn btn-pine" onClick={() => saveConsent(true)}>
            Allow statistics
          </button>
        )}
        {answer && !allowed ? null : (
          <button type="button" className="btn btn-line" onClick={() => saveConsent(false)}>
            {allowed ? "Stop counting my visits" : "Don't allow"}
          </button>
        )}
      </div>
    </div>
  );
}

export default function Cookies() {
  const shop = useShop();
  return (
    <div className="policy-page">
      <PageHead
        eyebrow="The small print"
        title="What this site keeps in your browser"
        titleId="cookies-title"
        crumbLabel="Cookies"
      >
        Two things, so the shop remembers your cart and this answer, and two more for counting visits only if you allow it.
      </PageHead>
      <section className="page-body" aria-labelledby="cookies-title">
        <div className="wrap">
          <div className="panel prose prose-page">
            <CookieChoice />
            <h2>Always, to make the shop work</h2>
            <dl className="keeps">
              <div>
                <dt>
                  <code>veronica.basket.v1</code>
                </dt>
                <dd>
                  What is in your cart: the products and how many. Prices are worked out again when you check
                  out.
                </dd>
              </div>
              <div>
                <dt>
                  <code>veronica.consent.v1</code>
                </dt>
                <dd>Your answer to the cookie question, and when you gave it, so the shop does not ask again.</dd>
              </div>
            </dl>
            <p>
              Both stay in this browser, for this address ({shop.brand.name}), and are never sent anywhere
              on their own. They are not cookies, and they last until you empty the cart, change your answer
              above or clear this site’s data in your browser’s settings.
            </p>

            <h2>Only when you sign in</h2>
            <dl className="keeps">
              <div>
                <dt>
                  <code>vx_at</code> and <code>vx_rt</code>
                </dt>
                <dd>
                  Keep you signed in: the first for up to an hour, the second to renew it for up to 30 days. Only this
                  site’s server reads them; the page’s own scripts cannot.
                </dd>
              </div>
              <div>
                <dt>
                  <code>vx_in</code>
                </dt>
                <dd>Says only that someone is signed in here, so the page knows to show your account. It holds no name.</dd>
              </div>
            </dl>
            <p>
              These are cookies, set when you sign in and removed when you sign out. On the sign-in pages, Google’s
              button is loaded from Google, and is used only if you choose to sign in with Google. When the shop
              asks for a “not a robot” check (on creating an account, a new password or an M-Pesa prompt), that
              check is Cloudflare Turnstile, loaded from Cloudflare for that step only.
            </p>

            <h2>Only if you allow statistics</h2>
            <dl className="keeps">
              <div>
                <dt>
                  <code>rx_visitor</code>
                </dt>
                <dd>A random number that tells a returning visit from a new one, kept for up to a year.</dd>
              </div>
              <div>
                <dt>
                  <code>rx_session</code>
                </dt>
                <dd>Groups the pages of one visit, for 30 minutes.</dd>
              </div>
            </dl>
            <p>
              These count visits for the studio through RegEx, the system the shop runs on. They hold no
              name, phone number or address, and nothing is counted until you allow it.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
