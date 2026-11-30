/**
 * "Searched, not on the shelf": what the search page does when a search finds
 * nothing. Plain functions, so the rules are tested without a browser.
 *
 *   - The panel is for a search with a word in it that found no products.
 *   - Each way on (the prescription page, a call, WhatsApp) appears only when
 *     the shop has published it for the pharmacy the customer collects from.
 *   - The shop is told about the search once per term per browser session,
 *     never for a search that found something, and a failure is silent.
 */

export const MISS_PATH = "/public/search-misses";
export const MISS_KEY_PREFIX = "veronica.search-miss.";

/** The term as RegEx keeps it: spaces collapsed, no control characters. */
export function cleanTerm(text = "") {
  return String(text ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The same search spelled differently counts as one: lower case. */
export function termKey(text = "") {
  return cleanTerm(text).toLowerCase();
}

/** True when the term is worth telling the shop about: 2 to 120 characters, with a letter in it. */
export function isReportable(text = "") {
  const term = cleanTerm(text);
  return term.length >= 2 && term.length <= 120 && /\p{L}/u.test(term);
}

/** The panel is drawn for a search (a word typed), on its first page, that found no products. */
export function showsMissPanel({ query = "", products = [], pageNumber = 1 } = {}) {
  return cleanTerm(query).length > 0 && (products || []).length === 0 && (pageNumber || 1) <= 1;
}

/** WhatsApp's own link with the question already written, or null when the branch publishes no WhatsApp. */
export function whatsappAsk(branch, term) {
  if (!branch?.whatsappHref) return null;
  return `${branch.whatsappHref}?text=${encodeURIComponent(`Hello, do you have ${cleanTerm(term)}?`)}`;
}

/**
 * What the panel shows for this term and pharmacy.
 * `prescriptionHref` is the site's prescription page, or "" where it has none.
 */
export function missPanel({ term = "", branch = null, prescriptionHref = "" } = {}) {
  const shown = cleanTerm(term);
  return {
    heading: `We could not find “${shown}” on the shelf`,
    line: "New works arrive often: the studio can tell you what is coming.",
    hours: branch?.hoursText ? `${branch.shortName || branch.name} is open ${branch.hoursText.replace(/^Every/, "every")}.` : null,
    prescriptionHref: prescriptionHref || null,
    telHref: branch?.telHref || null,
    phone: branch?.phone || null,
    whatsappHref: whatsappAsk(branch, shown),
    branchName: branch?.shortName || branch?.name || "",
  };
}

const sentThisPage = new Set();

function storage() {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Tell the shop what was searched for, once per term per session. Resolves
 * true only when the shop answered 202 (saved), so the page can say so.
 * `send(path, body)` is the site's sendToShop; `store` is sessionStorage.
 */
export async function reportMiss(term, { send, store = storage() } = {}) {
  if (!isReportable(term) || typeof send !== "function") return false;
  const key = termKey(term);
  const stored = `${MISS_KEY_PREFIX}${key}`;
  if (sentThisPage.has(stored)) return false;
  try {
    if (store?.getItem(stored)) return false;
  } catch {
    // No session storage: the page's own memory still stops a second send.
  }
  sentThisPage.add(stored);
  try {
    store?.setItem(stored, "1");
  } catch {
    // Not kept; the memory above is what is left.
  }
  try {
    const answer = await send(MISS_PATH, { term: cleanTerm(term), source: "search" });
    return Boolean(answer?.ok && answer.status === 202 && answer.data?.saved !== false);
  } catch {
    return false;
  }
}

/** For tests: forget what this page has already sent. */
export function forgetSentMisses() {
  sentThisPage.clear();
}
