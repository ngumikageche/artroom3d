/**
 * What kind of shop this template is for, said once.
 *
 * The words below are the template's, not any one shop's: it is an art
 * studio's storefront, and these are the phrases a page falls back on when the shop has
 * not written its own title or description in RegEx (SEO > Pages), where the
 * owner's wording always wins.
 */
export const SITE = {
  kind: "Art Studio",
  kindLower: "art studio",
  offering: "Original Art",
  offeringLower: "original paintings and works on paper",
  // Shown only until the shop's own name has been read from RegEx.
  fallbackName: "Kizazi",
};

/** Roughly what a search result prints before it cuts a title or a description off. */
export const TITLE_LIMIT = 60;
export const DESCRIPTION_LIMIT = 158;
