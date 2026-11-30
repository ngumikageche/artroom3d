/**
 * The shop's sitemap, with this storefront's own pages put in and taken out.
 *
 * /sitemap.xml is built by the shop's API, which knows the catalogue: the home
 * page, every product, every category, every article. It does not know this
 * storefront — so the pages that exist only here were never in it (all
 * products, offers, about, contact, branches, the prescription page, the
 * policies), and a category this storefront serves as `noindex` because it
 * holds nothing was. A search engine reads the first as "these pages are not
 * worth listing" and reports the second as a submitted page that asked not to
 * be indexed.
 *
 * server.mjs works both lists out for each request, as absolute URLs: `add` is
 * every page of its own that may be indexed, `drop` is every page it serves
 * `noindex`. Anything in `add` the API already lists is left as the API wrote
 * it, with its own last-modified date and image.
 */

function withoutTrailingSlash(url = "") {
  return String(url).trim().replace(/\/+$/, "");
}

/**
 * An address as the thing compared: host and path, without the scheme.
 *
 * The API writes its URLs with the scheme it believes the storefront is on and
 * this server writes its own with the one the request arrived on; behind a
 * proxy that does not pass the scheme along the two differ, and a page listed
 * as https would not be recognised as the one to drop when named as http.
 */
function comparable(url = "") {
  return withoutTrailingSlash(url).replace(/^https?:\/\//i, "").toLowerCase();
}

function originOf(url = "") {
  const match = /^(https?:\/\/[^/]+)/i.exec(String(url).trim());
  return match ? match[1] : "";
}

function escapeXml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unescapeXml(value = "") {
  return String(value)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

export function mergeSitemap(xml = "", { add = [], drop = [] } = {}) {
  const source = String(xml || "");
  // Not a sitemap this knows how to edit — an index of sitemaps, an error page.
  // Pass it through untouched rather than guess.
  if (!/<urlset[\s>]/.test(source) || !source.includes("</urlset>")) {
    return source;
  }

  const dropped = new Set((Array.isArray(drop) ? drop : []).map(comparable).filter(Boolean));
  const listed = new Set();
  let sitemapOrigin = "";

  const kept = source.replace(/[ \t]*<url>[\s\S]*?<\/url>[ \t]*\r?\n?/g, (block) => {
    const loc = /<loc>\s*([\s\S]*?)\s*<\/loc>/.exec(block);
    const url = loc ? unescapeXml(loc[1]) : "";
    const key = comparable(url);
    if (key && dropped.has(key)) {
      return "";
    }
    if (key) {
      listed.add(key);
      sitemapOrigin ||= originOf(url);
    }
    return block;
  });

  const extra = (Array.isArray(add) ? add : [])
    .map((url) => String(url || "").trim())
    .filter((url) => {
      const key = comparable(url);
      if (!key || dropped.has(key) || listed.has(key)) return false;
      listed.add(key);
      return true;
    })
    // Written with the same origin as the rest of the file, so one sitemap
    // never names the site two ways.
    .map((url) => (sitemapOrigin && originOf(url) ? `${sitemapOrigin}${url.slice(originOf(url).length)}` : url))
    .map((url) => `  <url>\n    <loc>${escapeXml(url)}</loc>\n  </url>\n`)
    .join("");

  return extra ? kept.replace("</urlset>", () => `${extra}</urlset>`) : kept;
}
