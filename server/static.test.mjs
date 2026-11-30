import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { cacheControlFor, findFile, looksLikeAsset } from "./static.mjs";

test("hashed assets are kept for a year, pages are revalidated, the rest for an hour", () => {
  assert.equal(cacheControlFor("/assets/index-abc.js", "text/javascript"), "public, max-age=31536000, immutable");
  assert.equal(cacheControlFor("/", "text/html; charset=utf-8"), "no-cache");
  assert.equal(cacheControlFor("/favicon.svg", "image/svg+xml"), "public, max-age=3600");
});

test("a product slug with a full stop in it is not mistaken for a file", () => {
  assert.equal(looksLikeAsset("/favicon.ico"), true);
  assert.equal(looksLikeAsset("/assets/x.js"), true);
  assert.equal(looksLikeAsset("/product/panadol"), false);
  // Looks like one by its ending; server.mjs also asks whether a page was wanted.
  assert.equal(looksLikeAsset("/product/5.11-boot"), false);
  assert.equal(looksLikeAsset("/product/vitamin-c.1000mg"), true);
});

test("only files inside the directory are found", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "storefront-static-"));
  await mkdir(path.join(root, "assets"));
  await writeFile(path.join(root, "assets", "a.js"), "x");
  await writeFile(path.join(root, "index.html"), "<html>");
  assert.equal(await findFile(root, "/assets/a.js"), path.join(root, "assets", "a.js"));
  assert.equal(await findFile(root, "/assets"), null);
  assert.equal(await findFile(root, "/missing.js"), null);
  assert.equal(await findFile(root, "/../../etc/passwd"), null);
  assert.equal(await findFile(root, "/..%2F..%2Fetc%2Fpasswd"), null);
  assert.equal(await findFile(root, "/%E0%A4%A"), null);
  assert.equal(await findFile(root, "/a%00.js"), null);
});

test("two bodies of the same length with the same beginning and end are not confused", async () => {
  const { send } = await import("./static.mjs");
  const { gunzipSync } = await import("node:zlib");
  const capture = () => {
    const headers = {};
    const response = {
      statusCode: 0,
      setHeader: (name, value) => { headers[name.toLowerCase()] = value; },
      end(payload) { this.payload = payload; },
    };
    return { response, headers };
  };
  const request = { method: "GET", headers: { "accept-encoding": "gzip" } };
  const filler = "x".repeat(2000);
  const first = JSON.stringify({ lead: filler, price: 100, tail: filler });
  const second = JSON.stringify({ lead: filler, price: 200, tail: filler });
  const a = capture();
  send(request, a.response, { body: first, contentType: "application/json" });
  const b = capture();
  send(request, b.response, { body: second, contentType: "application/json" });
  assert.equal(gunzipSync(a.response.payload).toString(), first);
  assert.equal(gunzipSync(b.response.payload).toString(), second);
  assert.equal(b.headers["content-encoding"], "gzip");
  assert.equal(b.headers.vary, "Accept-Encoding");
});
