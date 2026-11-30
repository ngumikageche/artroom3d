/**
 * The studio's looks and words.
 *
 * What is here is the design: the name as the logo spells it, the logo files,
 * the colour and the tagline. What can change in the studio's day (phone,
 * address, opening hours, M-Pesa till, WhatsApp) is read from RegEx (the
 * shop's branch) and never written here.
 *
 * `store` is the branch's code in RegEx (Settings -> Stores): the studio's
 * branch must have the code `kizazi`. The site was built for two pharmacies
 * on two addresses (Veronica), so the machinery for several brands is kept;
 * Kizazi is the only one, and `sister` is itself.
 */

export const BRANDS = {
  kizazi: {
    key: "kizazi",
    store: "kizazi",
    sister: "kizazi",
    name: "Kizazi",
    shortName: "Kizazi",
    // The branch's own town in RegEx is used when it has one.
    town: "",
    county: "",
    areas: [],
    tagline: "A virtual art studio",
    logo: {
      onLight: { src: "/brands/kizazi/logo.png", width: 280, height: 80 },
      onDark: { src: "/brands/kizazi/logo-light.png", width: 280, height: 80 },
    },
    icon: "/brands/kizazi/icon.png",
    themeColor: "#2b1d14",
    lineLabel: "Kizazi line",
  },
};

export const BRAND_KEYS = Object.keys(BRANDS);
export const DEFAULT_BRAND = "kizazi";

/** The brand for a key, or the default one for anything that is not a brand. */
export function brandFor(key) {
  return Object.hasOwn(BRANDS, key) ? BRANDS[key] : BRANDS[DEFAULT_BRAND];
}

export function isBrandKey(key) {
  return typeof key === "string" && Object.hasOwn(BRANDS, key);
}

/** The other pharmacy. */
export function sisterOf(key) {
  return brandFor(brandFor(key).sister);
}
