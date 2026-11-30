/**
 * The browser's half of the cookie question.
 *
 * Every page carries RegEx's visit counter as an inert block
 * (<script type="text/plain" id="rx-analytics" data-consent="statistics">,
 * written by server/tracking.mjs). It runs only once the visitor has allowed
 * statistics: startStatistics() copies it into a real script, once per page.
 *
 * Saying no after yes cannot stop a counter already running on the page, so
 * the page is loaded again without it, after the counter's two entries are
 * forgotten.
 */
import { CONSENT_KEY, parseConsent, serializeConsent, STATISTICS_KEYS } from "../shared/consent.mjs";

/** Fired on window whenever the answer changes; detail is the new answer. */
export const CONSENT_EVENT = "veronica:consent";

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The stored answer, or null when the visitor has not answered here. */
export function readConsent() {
  try {
    return parseConsent(storage()?.getItem(CONSENT_KEY) ?? "");
  } catch {
    return null;
  }
}

/** Runs the visit counter, once per page; nothing happens where the page carries none. */
export function startStatistics() {
  const holder = document.getElementById("rx-analytics");
  if (!holder || holder.dataset.started) return false;
  holder.dataset.started = "yes";
  const script = document.createElement("script");
  script.textContent = holder.textContent;
  document.head.appendChild(script);
  return true;
}

/**
 * Keeps the visitor's answer and acts on it: yes starts the counter now; no,
 * after a yes, forgets what the counter kept and reloads the page so it stops.
 * Where the browser will not store the answer, it still holds for this page.
 */
export function saveConsent(statistics) {
  const before = readConsent();
  const allowed = Boolean(statistics);
  try {
    storage()?.setItem(CONSENT_KEY, serializeConsent(allowed));
  } catch {
    // Private windows and full storage: the answer lasts for this page only.
  }
  const answer = { statistics: allowed, decidedAt: new Date().toISOString() };
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: answer }));
  if (allowed) {
    startStatistics();
  } else {
    for (const key of STATISTICS_KEYS) {
      try {
        storage()?.removeItem(key);
      } catch {
        // Nothing to forget.
      }
    }
    if (before?.statistics || document.getElementById("rx-analytics")?.dataset.started) window.location.reload();
  }
  return answer;
}
