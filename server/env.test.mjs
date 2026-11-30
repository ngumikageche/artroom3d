import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadEnvFile, normaliseOrigin, readConfig } from "./env.mjs";

test("settings are read under their new names, and their old ones still work", () => {
  const fresh = readConfig({ PUBLIC_API_BASE_URL: "https://api.example.com/", PUBLIC_API_KEY: "k1", PUBLIC_TENANT: "t1" });
  assert.equal(fresh.apiBase, "https://api.example.com");
  assert.equal(fresh.apiKey, "k1");
  assert.equal(fresh.tenant, "t1");
  assert.equal(fresh.legacyKeyInUse, false);

  const old = readConfig({ VITE_REGEX_API_URL: "https://api.example.com", VITE_REGEX_API_KEY: "k2", VITE_REGEX_TENANT: "t2" });
  assert.equal(old.apiKey, "k2");
  assert.equal(old.tenant, "t2");
  assert.equal(old.legacyKeyInUse, true);

  // The new name wins where both are present.
  assert.equal(readConfig({ PUBLIC_API_KEY: "new", VITE_REGEX_API_KEY: "old" }).apiKey, "new");
});

test("a bare API host is given its scheme, because fetch needs an absolute URL", () => {
  assert.equal(readConfig({ PUBLIC_API_BASE_URL: "api.example.com" }).apiBase, "https://api.example.com");
  assert.equal(readConfig({}).apiBase, "http://localhost:5000");
});

test("the site URL is an origin and nothing more", () => {
  assert.equal(normaliseOrigin("https://shop.example/"), "https://shop.example");
  assert.equal(normaliseOrigin("shop.example"), "https://shop.example");
  assert.equal(normaliseOrigin("https://shop.example/some/path?x=1"), "https://shop.example");
  assert.equal(normaliseOrigin(""), "");
  assert.equal(readConfig({ PUBLIC_SITE_URL: "https://shop.example/" }).siteUrl, "https://shop.example");
  assert.equal(readConfig({ CANONICAL_HOST_REDIRECT: "false" }).enforceCanonicalHost, false);
  assert.equal(readConfig({}).enforceCanonicalHost, true);
});

test("an env file fills in what is missing and overrides nothing", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "storefront-env-"));
  const file = path.join(dir, ".env");
  await writeFile(file, '# comment\nA=1\nB="two words"\nexport C=3\nD=has=equals\n\nNOT A LINE\n');
  const target = { A: "kept" };
  assert.equal(loadEnvFile(file, target), true);
  assert.deepEqual(target, { A: "kept", B: "two words", C: "3", D: "has=equals" });
  assert.equal(loadEnvFile(path.join(dir, "missing"), target), false);
});

test("a number that is not one falls back to the default", () => {
  const config = readConfig({ API_TIMEOUT_MS: "15s", CATALOGUE_CACHE_SECONDS: "soon", CATALOGUE_STALE_SECONDS: "-4", PORT: "http" });
  assert.equal(config.apiTimeoutMs, 15000);
  assert.equal(config.cacheSeconds, 90);
  assert.equal(config.staleSeconds, 600);
  assert.equal(config.port, 3000);
  const set = readConfig({ API_TIMEOUT_MS: "8000", CATALOGUE_CACHE_SECONDS: "30", CATALOGUE_STALE_SECONDS: "0" });
  assert.equal(set.apiTimeoutMs, 8000);
  assert.equal(set.cacheSeconds, 30);
  assert.equal(set.staleSeconds, 0);
});

test("Continue with Google is off unless the deployment switches it on", () => {
  assert.equal(readConfig({}).googleSignIn, false);
  assert.equal(readConfig({ GOOGLE_SIGN_IN: "off" }).googleSignIn, false);
  assert.equal(readConfig({ GOOGLE_SIGN_IN: "on" }).googleSignIn, true);
  assert.equal(readConfig({ GOOGLE_SIGN_IN: " TRUE " }).googleSignIn, true);
});
