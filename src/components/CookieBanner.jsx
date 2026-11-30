/**
 * Cookie consent, asked once and asked fairly. The site keeps two kinds of
 * thing in the browser: what it needs to work (the cart,
 * this answer), always on and shown as such, and visit statistics, off until
 * the visitor says yes. "Reject all" is exactly as easy as "Accept all": two
 * buttons, the same size, side by side. "Cookie settings" opens the two
 * purposes with a switch for statistics. Nothing is counted before a yes, and
 * closing the page is not a yes: the question comes back next time.
 *
 * Drawn only in the browser, after it has read the stored answer, so the page
 * the server wrote and the one the browser takes over match. A visitor who
 * already answered never sees it; the Cookies page lets them change it.
 */
import { useEffect, useId, useState } from "react";
import { CONSENT_EVENT, readConsent, saveConsent, startStatistics } from "../lib/analytics.js";
import { buildCookiePolicyLink, POLICY_PAGES } from "../shared/routes.mjs";

export const COOKIE_PURPOSES = [
  {
    id: "necessary",
    label: "Necessary",
    locked: true,
    text: "Your cart and this answer. Kept in your browser only, never sent anywhere on their own. The shop cannot work without them.",
  },
  {
    id: "statistics",
    label: "Statistics",
    locked: false,
    text: "Counts visits with a random number, so the studio sees which pages help people. Nothing names you. Counted through RegEx, the system the shop runs on.",
  },
];

export default function CookieBanner({ hasPrivacyPolicy = false }) {
  const [asking, setAsking] = useState(false);
  const [settings, setSettings] = useState(false);
  const [statistics, setStatistics] = useState(false);
  const ids = useId();

  useEffect(() => {
    const answer = readConsent();
    if (answer?.statistics) startStatistics();
    setAsking(!answer);
    const answered = () => setAsking(false);
    window.addEventListener(CONSENT_EVENT, answered);
    return () => window.removeEventListener(CONSENT_EVENT, answered);
  }, []);

  if (!asking) return null;

  return (
    <section className={settings ? "cookie-ask open" : "cookie-ask"} role="region" aria-labelledby={`${ids}-title`}>
      <h2 id={`${ids}-title`}>Cookies and your privacy</h2>
      <p>
        We keep only what the shop needs to work. With your permission we also count visits, without your name, to
        improve the site. See our <a href={buildCookiePolicyLink()}>cookie policy</a>
        {hasPrivacyPolicy ? (
          <>
            {" "}and <a href={POLICY_PAGES.privacy.path}>privacy policy</a>
          </>
        ) : null}
        .
      </p>

      {settings ? (
        <ul className="cookie-purposes" aria-label="Cookie settings">
          {COOKIE_PURPOSES.map((purpose) => {
            const on = purpose.locked || statistics;
            return (
              <li key={purpose.id}>
                <div className="cookie-purpose-head">
                  <span id={`${ids}-${purpose.id}`}>{purpose.label}</span>
                  {purpose.locked ? (
                    <span className="cookie-always">Always on</span>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-labelledby={`${ids}-${purpose.id}`}
                      className={on ? "cookie-switch on" : "cookie-switch"}
                      onClick={() => setStatistics((value) => !value)}
                    >
                      <span aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p>{purpose.text}</p>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="cookie-ask-buttons">
        <button type="button" className="btn btn-line" onClick={() => saveConsent(false)}>
          Reject all
        </button>
        <button type="button" className="btn btn-pine" onClick={() => saveConsent(true)}>
          Accept all
        </button>
      </div>
      <button
        type="button"
        className="cookie-settings-link"
        aria-expanded={settings}
        onClick={() => (settings ? saveConsent(statistics) : setSettings(true))}
      >
        {settings ? "Save my choices" : "Cookie settings"}
      </button>
    </section>
  );
}
