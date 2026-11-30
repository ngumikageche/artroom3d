/**
 * Files out of dist/, sent properly: the right type, compressed, and cached
 * for as long as each kind of file can safely be kept.
 */
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

export const MIME_TYPES = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

/** A trailing dot followed by a short run of letters and digits, and nothing else. */
export function looksLikeAsset(pathname = "") {
  return /\.[a-z0-9]{1,11}$/i.test(pathname);
}

/**
 * How long a browser may keep a file.
 *
 * Everything under /assets/ is written by Vite with a hash of its contents in
 * its name, so it can never change without its address changing: a year, and
 * `immutable` so it is not even revalidated. A page changes whenever the shop
 * edits its catalogue, so it is revalidated every time (`no-cache` means
 * "check", not "do not keep"). Everything else — icons, the placeholder — an
 * hour.
 */
export function cacheControlFor(pathname, contentType = "") {
  if (pathname.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  return contentType.startsWith("text/html") ? "no-cache" : "public, max-age=3600";
}

/**
 * Resolve a request path to a file inside `root`, or null.
 *
 * Null for anything that is not a plain file strictly inside the directory: a
 * path that climbs out of it, a directory, a missing file.
 */
export async function findFile(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const filePath = path.join(root, path.normalize(decoded));
  if (filePath !== root && !filePath.startsWith(root + path.sep)) return null;
  try {
    const info = await stat(filePath);
    return info.isFile() ? filePath : null;
  } catch {
    return null;
  }
}

const compressedCache = new Map();

/**
 * Compressed once per distinct body, not once per request: brotli at a high
 * quality is expensive, and the same few files and pages answer most requests.
 *
 * The body is recognised by a hash of all of it. Its length and its first few
 * bytes are not enough: a price that changes from 100 to 200 leaves a product
 * list exactly as long, starting and ending exactly as before, and the copy
 * compressed for the old list would have been sent in place of the new one.
 */
function compress(body, encoding, remember = true) {
  const key = remember ? `${encoding}:${createHash("sha1").update(body).digest("base64")}` : "";
  const hit = remember ? compressedCache.get(key) : null;
  if (hit) return hit;
  const compressed = encoding === "br"
    ? brotliCompressSync(body, {
      params: {
        // Hashed assets are compressed once and kept; pages are compressed far
        // more often, so they get a level that costs a millisecond, not fifty.
        [constants.BROTLI_PARAM_QUALITY]: body.length > 200_000 ? 9 : 5,
        [constants.BROTLI_PARAM_SIZE_HINT]: body.length,
      },
    })
    : gzipSync(body, { level: 6 });
  if (!remember) return compressed;
  if (compressedCache.size > 512) compressedCache.clear();
  compressedCache.set(key, compressed);
  return compressed;
}

const COMPRESSIBLE = /^(text\/|application\/(javascript|json|xml|manifest\+json)|image\/svg\+xml)/;

/**
 * Send a body, compressed if the client asked for it.
 *
 * `Vary: Accept-Encoding` is not optional: without it a shared cache can hand
 * a compressed body to a client that never asked for one. Content-Length is
 * set explicitly so a HEAD reports what a GET would send.
 */
export function send(request, response, { status = 200, body, contentType, headers = {}, remember = true }) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body ?? ""), "utf8");
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined && value !== null && value !== "") response.setHeader(name, value);
  }
  response.setHeader("Content-Type", contentType);
  response.setHeader("X-Content-Type-Options", "nosniff");

  let out = payload;
  if (COMPRESSIBLE.test(contentType) && payload.length >= 1024) {
    response.setHeader("Vary", "Accept-Encoding");
    const accepted = String(request.headers["accept-encoding"] || "");
    const encoding = /\bbr\b/.test(accepted) ? "br" : /\bgzip\b/.test(accepted) ? "gzip" : "";
    if (encoding) {
      // `remember: false` is for answers that belong to one visitor (their
      // orders, their account): compressed, but not kept.
      out = compress(payload, encoding, remember);
      response.setHeader("Content-Encoding", encoding);
    }
  }

  response.statusCode = status;
  response.setHeader("Content-Length", out.length);
  if (request.method === "HEAD") return response.end();
  return response.end(out);
}

export async function sendFile(request, response, filePath, pathname, { status = 200, headers = {} } = {}) {
  const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  const body = await readFile(filePath);
  return send(request, response, {
    status,
    body,
    contentType,
    headers: { "Cache-Control": cacheControlFor(pathname, contentType), ...headers },
  });
}
