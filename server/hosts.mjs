/**
 * Which pharmacy a request is for, from the address it arrived on.
 *
 * One server answers for both web addresses. The address decides the brand:
 * the logo, the colours, the words, and the pharmacy the visitor collects
 * from unless they choose the other one. So the answer to "which address is
 * this" must come from something the visitor cannot simply make up:
 *
 *   - the Host header, which nginx sets from the address it accepted the
 *     connection for, and nothing else. X-Forwarded-Host is never read: a
 *     visitor could send one and have this server write Tenara's page under
 *     Anaya's address, or canonical links pointing at a site of their own.
 *   - a fixed list of addresses, SITES, read once at start. A host on the
 *     list is that brand. "www." in front of a listed host is sent to the
 *     listed host. Anything else (an IP address, an old name, a made-up
 *     header) is sent to the first site, so no page is ever written for an
 *     address that is not the shop's.
 *
 * Without SITES (a laptop, the tests) every host is served, as the default
 * brand unless ?brand= names the other one: a preview switch, never on in a
 * deployment.
 */
import { BRANDS, DEFAULT_BRAND, isBrandKey } from "../src/shared/brands.mjs";

/** "tenara=https://a.example anaya=https://b.example" → [{ brand, origin, host }]. */
export function parseSites(value = "") {
  const sites = [];
  const seenBrands = new Set();
  const seenHosts = new Set();
  for (const part of String(value || "").split(/[\s,]+/).filter(Boolean)) {
    const at = part.indexOf("=");
    if (at <= 0) throw new Error(`SITES: "${part}" is not brand=https://address`);
    const brand = part.slice(0, at).trim().toLowerCase();
    const address = part.slice(at + 1).trim();
    if (!isBrandKey(brand)) throw new Error(`SITES: "${brand}" is not one of ${Object.keys(BRANDS).join(", ")}`);
    let url;
    try {
      url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
    } catch {
      throw new Error(`SITES: "${address}" is not a web address`);
    }
    if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
      throw new Error(`SITES: "${address}" must be an address with nothing after the host`);
    }
    const host = url.host.toLowerCase();
    if (seenBrands.has(brand)) throw new Error(`SITES: ${brand} is listed twice`);
    if (seenHosts.has(host)) throw new Error(`SITES: ${host} is listed twice`);
    seenBrands.add(brand);
    seenHosts.add(host);
    sites.push({ brand, origin: `${url.protocol}//${host}`, host });
  }
  return sites;
}

/** The Host header as compared: lower case, without a trailing dot. */
export function requestHost(headers = {}) {
  const raw = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\.(?=:|$)/, "");
}

/**
 * What to do with a request: serve it as a brand, or redirect it.
 *
 *   { kind: "serve", brand, origin }
 *   { kind: "redirect", location }
 *
 * `previewBrand` is the ?brand= of the request, honoured only when no sites
 * are configured.
 */
export function resolveSite({ sites = [], host = "", protocol = "http", pathWithQuery = "/", previewBrand = "" } = {}) {
  if (!sites.length) {
    const brand = isBrandKey(previewBrand) ? previewBrand : DEFAULT_BRAND;
    const origin = host ? `${protocol}://${host}` : "";
    return { kind: "serve", brand, origin };
  }
  const exact = sites.find((site) => site.host === host);
  if (exact) return { kind: "serve", brand: exact.brand, origin: exact.origin };
  const bare = host.startsWith("www.") ? host.slice(4) : "";
  const target = (bare && sites.find((site) => site.host === bare)) || sites[0];
  return { kind: "redirect", location: `${target.origin}${safePath(pathWithQuery)}` };
}

/** A path to put after an origin: one leading slash, never "//elsewhere". */
function safePath(pathWithQuery = "/") {
  const text = String(pathWithQuery || "/");
  if (!text.startsWith("/")) return "/";
  return `/${text.replace(/^[/\\]+/, "")}`;
}

/** Every site's origin by brand, for links from one pharmacy's pages to the other's. */
export function originsByBrand(sites = []) {
  return Object.fromEntries(sites.map((site) => [site.brand, site.origin]));
}
