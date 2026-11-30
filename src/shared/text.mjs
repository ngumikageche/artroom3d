/**
 * Small text helpers shared by the browser bundle and the Node server.
 *
 * Everything in src/shared is plain ES modules with no imports from the rest of
 * the app, no `window`, and no `import.meta` — the server reads these files
 * directly, so anything that only exists in a browser or only inside Vite would
 * take the server down at start.
 */

export function normalizeSpace(value = "") {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

/** The same rule RegEx uses for its own slugs: lower case, runs of anything else become one hyphen. */
export function slugify(value = "") {
  return String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The longest run of whole words that fits; never half of one. */
export function clipWords(text = "", limit = 60) {
  const value = normalizeSpace(text);
  if (value.length <= limit) return value;
  const cut = value.slice(0, limit + 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : value.slice(0, limit)).replace(/[\s,;:|–—-]+$/, "");
}

/**
 * A description cut the way a search result would cut it, but on our terms:
 * at the end of a sentence when one ends late enough, otherwise at a whole word
 * with an ellipsis, so the reader can tell text is missing.
 */
export function clipDescription(text = "", limit = 158) {
  const value = normalizeSpace(text);
  if (value.length <= limit) return value;
  const within = value.slice(0, limit + 1);
  const sentenceEnd = Math.max(within.lastIndexOf(". "), within.lastIndexOf("! "), within.lastIndexOf("? "));
  if (sentenceEnd >= 110) return within.slice(0, sentenceEnd + 1);
  return `${clipWords(value, limit - 1)}…`;
}

// Longer than any description a page prints; nothing past it is read.
const STRIP_HTML_LIMIT = 100000;

/**
 * `text` without its <script>…</script> and <style>…</style> blocks.
 *
 * Done by hand, not with one pattern: a pattern that looks ahead for the
 * closing tag starts that search again at every opening tag, and on text with
 * many openings and no closing that is slow enough to hold up every other
 * request while it runs. Here each closing tag is looked for once.
 */
function dropBlocks(text) {
  const opening = /<(script|style)/gi;
  const unclosed = new Set();
  let out = "";
  let from = 0;
  let match;
  while ((match = opening.exec(text))) {
    const tag = match[1].toLowerCase();
    if (unclosed.has(tag)) continue;
    const closing = new RegExp(`</${tag}>`, "gi");
    closing.lastIndex = match.index;
    const end = closing.exec(text);
    if (!end) {
      // No closing tag from here on, so none for any later opening either.
      unclosed.add(tag);
      continue;
    }
    out += `${text.slice(from, match.index)} `;
    from = end.index + end[0].length;
    opening.lastIndex = from;
  }
  return out + text.slice(from);
}

/** Text out of whatever a rich-text field holds: tags dropped, entities left readable. */
export function stripHtml(value = "") {
  return normalizeSpace(
    dropBlocks(String(value ?? "").slice(0, STRIP_HTML_LIMIT))
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/(p|div|li|h[1-6])>/gi, " ")
      // [^<>], not [^>]: a "<" that never closes is then given up on at the
      // next "<", instead of being followed to the end of the text each time.
      .replace(/<[^<>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#0?39;/gi, "'")
  );
}

/**
 * The same, keeping the paragraphs.
 *
 * An article or a product description is written in paragraphs, as markup or
 * as plain lines, and is printed with its line breaks kept. stripHtml joins it
 * all into one line, which is right for a title or a meta description and
 * turned every article into a single block of text.
 */
export function paragraphText(value = "") {
  const marked = dropBlocks(String(value ?? "").slice(0, STRIP_HTML_LIMIT).replace(/\r\n?/g, "\n"))
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, "\n\n");
  return marked
    .split("\n")
    .map((line) => stripHtml(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function escapeHtml(value = "") {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * JSON that is safe inside a <script> element.
 *
 * A product name containing "</script>" would otherwise close the element it
 * is written into, and everything after it would be read as markup.
 */
export function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(LINE_SEPARATOR, "\\u2028")
    .replace(PARAGRAPH_SEPARATOR, "\\u2029");
}

// Valid in JSON, line terminators in older JavaScript: written by code point so
// this file never contains the characters themselves.
const LINE_SEPARATOR = new RegExp(String.fromCharCode(0x2028), "g");
const PARAGRAPH_SEPARATOR = new RegExp(String.fromCharCode(0x2029), "g");

const CURRENCY_LABELS = { KES: "KSh", UGX: "USh", TZS: "TSh", RWF: "RF", USD: "$" };

/**
 * A price as the shop would write it: KSh 2,500 — and the cents only when
 * there are any.
 */
export function formatPrice(amount, currency = "KES") {
  const value = Number(amount);
  if (!Number.isFinite(value)) return "";
  const code = String(currency || "KES").toUpperCase();
  const label = CURRENCY_LABELS[code] || code;
  const hasCents = Math.round(value * 100) % 100 !== 0;
  const digits = value.toLocaleString("en-KE", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return label === "$" ? `$${digits}` : `${label} ${digits}`;
}

/** Text made safe to use inside a regular expression as itself. */
export function escapeRegExp(value = "") {
  return String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * An address for use inside CSS `url("…")`.
 *
 * Escaping for HTML is not enough there: a quote or a bracket ends the string
 * as far as CSS is concerned, and what follows is read as more declarations.
 * Each such character is written as its percent-escape, which is the same
 * address to the server it names.
 */
export function cssUrl(value = "") {
  return String(value ?? "").replace(/["'()\\<>\s]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
}

/** "a, b and c" */
export function formatList(items = []) {
  const list = items.map((item) => normalizeSpace(item)).filter(Boolean);
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** A bare host as somebody typed it, made into something a browser can open. */
export function withScheme(value = "") {
  const raw = normalizeSpace(value);
  if (!raw) return "";
  // "https:www.facebook.com/…" — a scheme typed without its slashes.
  const repaired = raw.replace(/^(https?):(?!\/\/)\/*/i, "$1://");
  return /^https?:\/\//i.test(repaired) ? repaired : `https://${repaired}`;
}

/** Only ever an http(s) address; anything else (javascript:, data:, a bare "#") is nothing. */
export function safeHttpUrl(value = "") {
  const raw = normalizeSpace(value);
  if (!/^https?:\/\//i.test(raw)) return "";
  try {
    const url = new URL(raw);
    // A "link" that is only a fragment on some page is not a picture or a place.
    if (!url.hostname) return "";
    return url.toString();
  } catch {
    return "";
  }
}

/**
 * Digits in international form for a wa.me link, or "" when there is no such
 * form to be had: too few digits to be a number, or a number typed the local
 * way ("07…") with no country code to put in front of it.
 */
export function whatsappDigits(value = "", countryCode = "254") {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (!raw.startsWith("+") && digits.startsWith("0")) {
    if (!countryCode) return "";
    digits = `${countryCode}${digits.slice(1)}`;
  }
  return digits.length >= 9 ? digits : "";
}
