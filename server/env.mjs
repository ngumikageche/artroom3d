/**
 * Configuration, read once at start.
 *
 * The API key and tenant are read here, from the server's own environment, and
 * nowhere else. They used to be VITE_ variables, which Vite compiles into the
 * JavaScript every visitor downloads: anyone could read the key out of the
 * bundle and call the shop's API as the shop. The browser now talks to /api on
 * this server and never sees the key. (The tenant's name is not a secret: the
 * analytics snippet RegEx gives every site prints it, and so does this one.)
 */
import { existsSync, readFileSync } from "node:fs";

/**
 * KEY=value lines from a file, without overriding what the process was started
 * with. In the container the environment arrives through docker's --env-file
 * and this finds nothing to do; it exists so `npm start` on a laptop reads the
 * same .env the container would be given.
 */
export function loadEnvFile(filePath, target = process.env) {
  if (!existsSync(filePath)) return false;
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (target[key] !== undefined) continue;
    let value = rawValue;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    target[key] = value;
  }
  return true;
}

function firstValue(env, names) {
  for (const name of names) {
    const value = String(env[name] ?? "").trim();
    if (value) return value;
  }
  return "";
}

/** An origin (scheme and host, no path), or "" when the value is not one. */
export function normaliseOrigin(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!url.hostname) return "";
    return `${url.protocol}//${url.host}`;
  } catch {
    return "";
  }
}

/** A setting that must be a number: the value given, or `fallback` when it is not one. */
function numberSetting(value, fallback, { min = 0 } = {}) {
  const text = String(value ?? "").trim();
  if (!text) return fallback;
  const number = Number(text);
  return Number.isFinite(number) && number >= min ? number : fallback;
}

export function readConfig(env = process.env) {
  // The older VITE_REGEX_* names are still read so an existing .env keeps
  // working after an upgrade — but rename them: the prefix is a promise to
  // publish, and the key is not something to publish.
  const apiBase = firstValue(env, ["PUBLIC_API_BASE_URL", "REGEX_API_URL", "VITE_REGEX_API_URL"]).replace(/\/+$/, "");
  const legacyKeyInUse = !firstValue(env, ["PUBLIC_API_KEY", "REGEX_API_KEY"]) && Boolean(firstValue(env, ["VITE_REGEX_API_KEY"]));

  return {
    port: numberSetting(env.PORT, 3000, { min: 1 }),
    apiBase: apiBase ? (/^https?:\/\//i.test(apiBase) ? apiBase : `https://${apiBase}`) : "http://localhost:5000",
    apiKey: firstValue(env, ["PUBLIC_API_KEY", "REGEX_API_KEY", "VITE_REGEX_API_KEY"]),
    tenant: firstValue(env, ["PUBLIC_TENANT", "REGEX_TENANT", "VITE_REGEX_TENANT"]),
    // The public https:// address of the shop. Canonical links, og:url and the
    // sitemap are written from it. Left empty, the address each request
    // arrived on is used instead — right behind one nginx, wrong on a preview
    // host, which is why a deployment sets it.
    siteUrl: normaliseOrigin(firstValue(env, ["PUBLIC_SITE_URL", "VITE_PUBLIC_SITE_URL"])),
    // Send every other host name to siteUrl with a 301 (www, an old domain).
    enforceCanonicalHost: /^(1|true|yes)$/i.test(String(env.CANONICAL_HOST_REDIRECT ?? "true")),
    webhookSecret: firstValue(env, ["REGEX_WEBHOOK_SIGNING_SECRET"]),
    // A value that is not a number ("15s") falls back to the default rather
    // than becoming NaN — as a timeout that failed every call to the API, and
    // as a cache lifetime it set a timer firing without pause.
    apiTimeoutMs: numberSetting(env.API_TIMEOUT_MS, 15000, { min: 1000 }),
    // How long a catalogue answer is reused before the API is asked again,
    // and how much longer it may be handed out while a fresh copy is fetched.
    cacheSeconds: Math.max(5, numberSetting(env.CATALOGUE_CACHE_SECONDS || env.PAGE_CACHE_SECONDS, 90)),
    staleSeconds: numberSetting(env.CATALOGUE_STALE_SECONDS, 600),
    // How long a browser keeps to https:// for these addresses once it has
    // been here over https (Strict-Transport-Security). 0 sends nothing.
    // Subdomains are left out: the pharmacies' other names (mail, say) are
    // theirs, and need not be on https.
    hstsMaxAge: Math.floor(numberSetting(env.HSTS_MAX_AGE, 31536000)),
    // "Continue with Google" on the sign-in pages. Off until both addresses
    // are among the Authorized JavaScript origins of the Google client RegEx
    // signs in with: before that, Google refuses to draw the button.
    googleSignIn: /^(1|on|true|yes)$/i.test(String(env.GOOGLE_SIGN_IN || "").trim()),
    legacyKeyInUse,
  };
}
