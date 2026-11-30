/**
 * A customer's sign-in, kept by this server rather than by the page.
 *
 * RegEx signs a customer in with two tokens in the body of its answer: an
 * access token (an hour) and a refresh token (thirty days). Handed to the
 * page, they would sit in storage any script on it can read. Instead the
 * server takes them out of the answer and keeps them in cookies the page's
 * scripts cannot read (HttpOnly), which the browser sends back only to this
 * site's /api. On the way through /api the access token becomes the
 * Authorization header RegEx expects; when it has run out, the refresh token
 * is spent for a new pair first.
 *
 * A third cookie, readable by the page, says only "someone is signed in here"
 * so the page knows to ask who: a visitor who never signed in costs RegEx
 * nothing.
 *
 * A cookie goes with every request to its site, including one started by
 * another site's page, so a call that changes something and carries the
 * sign-in must come from one of this site's own pages (its Origin). The
 * cookies are SameSite=Lax as well.
 */

export const ACCESS_COOKIE = "vx_at";
export const REFRESH_COOKIE = "vx_rt";
export const MARK_COOKIE = "vx_in";

const COOKIE_PATH = "/api";
// RegEx's own lifetimes, used when an answer does not say.
const ACCESS_SECONDS = 3600;
const REFRESH_SECONDS = 30 * 24 * 3600;

/** RegEx's answers that start a session: their tokens are kept here, never sent on. */
export const ISSUING = new Set([
  "POST /public/customers/login",
  "POST /public/customers/google",
  "POST /public/customers/refresh",
]);
export const LOGOUT = "POST /public/customers/logout";
export const REFRESH_PATH = "/public/customers/refresh";

/** The cookies of a request, by name. A malformed pair is skipped, not fatal. */
export function parseCookies(header = "") {
  const cookies = {};
  for (const part of String(header || "").split(";")) {
    const at = part.indexOf("=");
    if (at < 1) continue;
    const name = part.slice(0, at).trim();
    let value = part.slice(at + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      value = decodeURIComponent(value);
    } catch {
      continue;
    }
    if (name && !(name in cookies)) cookies[name] = value;
  }
  return cookies;
}

/** A token as a cookie value: only what a JWT can hold. */
function tokenValue(token) {
  const text = String(token || "");
  return /^[A-Za-z0-9._~+/=-]{10,4096}$/.test(text) ? text : "";
}

function seconds(value, fallback) {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function cookie(name, value, { maxAge, secure, httpOnly = true, path = COOKIE_PATH }) {
  const parts = [`${name}=${value}`, `Path=${path}`, `Max-Age=${maxAge}`, "SameSite=Lax"];
  if (httpOnly) parts.push("HttpOnly");
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/**
 * The Set-Cookie lines for a RegEx answer carrying tokens, or [] when it
 * carries none worth keeping. The access cookie lives as long as the token;
 * the refresh cookie and the mark as long as the refresh token (a refresh
 * answer without a new one keeps the old one, which is not touched).
 */
export function sessionCookies(answer = {}, { secure = true } = {}) {
  const access = tokenValue(answer.access_token);
  if (!access) return [];
  const lines = [cookie(ACCESS_COOKIE, access, { maxAge: Math.max(60, seconds(answer.expires_in, ACCESS_SECONDS) - 30), secure })];
  const refresh = tokenValue(answer.refresh_token);
  if (refresh) {
    const maxAge = seconds(answer.refresh_expires_in, REFRESH_SECONDS);
    lines.push(cookie(REFRESH_COOKIE, refresh, { maxAge, secure }));
    lines.push(cookie(MARK_COOKIE, "1", { maxAge, secure, httpOnly: false, path: "/" }));
  }
  return lines;
}

/** The Set-Cookie lines that end a session here. */
export function clearedCookies({ secure = true } = {}) {
  return [
    cookie(ACCESS_COOKIE, "", { maxAge: 0, secure }),
    cookie(REFRESH_COOKIE, "", { maxAge: 0, secure }),
    cookie(MARK_COOKIE, "", { maxAge: 0, secure, httpOnly: false, path: "/" }),
  ];
}

/** RegEx's answer with the tokens taken out; anything that is not JSON is left as it is. */
export function withoutTokens(payload) {
  let data;
  try {
    data = JSON.parse(Buffer.isBuffer(payload) ? payload.toString("utf8") : String(payload));
  } catch {
    return payload;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return payload;
  for (const key of ["access_token", "refresh_token", "token", "accessToken", "refreshToken"]) delete data[key];
  data.signed_in = true;
  return Buffer.from(JSON.stringify(data));
}

/** The tokens in a RegEx answer body, or null. */
export function tokensIn(payload) {
  try {
    const data = JSON.parse(Buffer.isBuffer(payload) ? payload.toString("utf8") : String(payload));
    return data && typeof data === "object" && tokenValue(data.access_token) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Whether a request that changes something came from this site's own page.
 * The browser writes Origin on every such fetch; a page elsewhere cannot make
 * it say this site. With no Origin, a Referer from this site will do; with
 * neither, the request is not believed.
 */
export function fromOwnPage(headers = {}, siteOrigin = "", host = "") {
  const allowed = new Set();
  for (const value of [siteOrigin]) {
    try {
      if (value) allowed.add(new URL(value).host.toLowerCase());
    } catch {
      // not an address
    }
  }
  if (host) allowed.add(String(host).toLowerCase().replace(/\.$/, ""));
  const said = headers.origin || headers.referer || "";
  if (!said || said === "null") return false;
  try {
    return allowed.has(new URL(said).host.toLowerCase());
  } catch {
    return false;
  }
}
