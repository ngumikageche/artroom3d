/**
 * No raw invisible characters in the source.
 *
 * A no-break space, a zero-width joiner or a line separator typed straight
 * into a file looks like nothing in an editor, and editors strip or change
 * them on save. One that went missing from a RegEx page once broke it. Write
 * them as escapes instead (\u00a0 in JavaScript, &nbsp; in HTML, \a0 in CSS).
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCANNED = ["src", "server", "docs", "design", "index.html", "server.mjs", "vite.config.mjs", "README.md", "DEPLOYMENT.md"];
const TEXT = /\.(m?js|jsx|css|html|md|json|txt|svg)$/i;
const INVISIBLE = /[\u00a0\u200b-\u200f\u2028\u2029\u2060\ufeff]/;

function* files(entry) {
  const full = path.join(root, entry);
  let info;
  try {
    info = statSync(full);
  } catch {
    return;
  }
  if (info.isFile()) {
    if (TEXT.test(full)) yield full;
    return;
  }
  for (const name of readdirSync(full)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    yield* files(path.join(entry, name));
  }
}

test("no file holds a raw invisible character", () => {
  const found = [];
  for (const entry of SCANNED) {
    for (const file of files(entry)) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        const match = INVISIBLE.exec(line);
        if (match) {
          const code = match[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
          found.push(`${path.relative(root, file)}:${index + 1} U+${code}`);
        }
      });
    }
  }
  assert.deepEqual(found, [], `write these as escapes:\n${found.join("\n")}`);
});
