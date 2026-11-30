/**
 * The visitor's answer to the one question this site asks: may visits be
 * counted? It is kept in this browser as { statistics, decidedAt }, under a
 * key of its own. Nothing is counted until the answer is yes; no answer is
 * not a yes.
 *
 * Plain functions over the stored text, so the server, the browser and the
 * tests read it the same way. src/lib/analytics.js does the browser's part.
 */

export const CONSENT_KEY = "veronica.consent.v1";

/** What the snippet keeps once it runs; forgotten when the answer becomes no. */
export const STATISTICS_KEYS = ["rx_visitor", "rx_session"];

/** The stored answer, or null when the visitor has not answered (or it cannot be read). */
export function parseConsent(raw) {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || typeof value.statistics !== "boolean") return null;
    return { statistics: value.statistics, decidedAt: typeof value.decidedAt === "string" ? value.decidedAt : "" };
  } catch {
    return null;
  }
}

/** The text to store for an answer, dated. */
export function serializeConsent(statistics, now = new Date()) {
  return JSON.stringify({ statistics: Boolean(statistics), decidedAt: now.toISOString() });
}
