/**
 * The built index.html with one page's content put into it.
 *
 * `vite build` writes dist/index.html with three markers in it. This fills
 * them: the page's tags between the seo markers in <head>, its HTML inside
 * #root, and the app's start-up settings just before its script.
 */
import { safeJson } from "../src/shared/text.mjs";

const SEO_BLOCK = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;
const BODY_MARK = "<!-- app:html -->";
const CONFIG_MARK = "<!-- app:config -->";

export function hasMarkers(template = "") {
  return SEO_BLOCK.test(template) && template.includes(BODY_MARK) && template.includes(CONFIG_MARK);
}

export function composeDocument(template, { head = "", body = "", config = null, tracking = "", lang = "", brand = "" } = {}) {
  let html = String(template);
  // Function replacements throughout: a "$&" in a product's name must be
  // printed, not read as an instruction to String.replace.
  if (head) html = html.replace(SEO_BLOCK, () => `<!-- seo:start -->\n    ${head}\n    <!-- seo:end -->`);
  html = html.replace(BODY_MARK, () => body || "");
  const settings = config ? `<script>window.__STOREFRONT__=${safeJson(config)}</script>` : "";
  html = html.replace(CONFIG_MARK, () => [settings, tracking].filter(Boolean).join("\n    "));
  if (lang) html = html.replace(/<html lang="[^"]*"/, () => `<html lang="${lang}"`);
  // The pharmacy whose colours the page wears (styles/tokens.css). Only a
  // brand key ever goes here: letters, nothing that could leave the attribute.
  if (/^[a-z]+$/.test(brand)) html = html.replace(/data-brand="[^"]*"/, () => `data-brand="${brand}"`);
  return html;
}
