/**
 * The words design v2 gives each address (its BRANDS object): the hero's
 * headline and introduction when the shop has no slides of its own, the
 * footer's line about the shop and its legal line. Keyed by brand. Everything else a
 * component prints comes from its props: branches, tills, phone numbers.
 */
import { DEFAULT_BRAND } from "../shared/brands.mjs";

export const BRAND_WORDS = {
  kizazi: {
    headline: "Walk into the studio.",
    intro: "Original paintings and works on paper. Walk around the studio, open a painting to see its collection, and order here with M-Pesa.",
    introShort: "Original art. Order here and pay with M-Pesa.",
    tagline: "Kizazi is a virtual art studio: original paintings and works on paper, and the Colour Journal, short reads on mixing and choosing colour.",
    legal: "Kizazi",
  },
};

/** The words for a brand key, or the default brand's for anything else. */
export function brandWordsFor(brandKey) {
  return Object.hasOwn(BRAND_WORDS, brandKey) ? BRAND_WORDS[brandKey] : BRAND_WORDS[DEFAULT_BRAND];
}

/**
 * A headline as v2 sets it: each clause on its own line and the last one in
 * italics. "Reliable care, every day." becomes ["Reliable care,", "every day."].
 */
export function headlineLines(text = "") {
  const words = String(text).trim();
  if (!words) return [];
  const parts = words.split(/(?<=[.,;:!?])\s+/).filter(Boolean);
  return parts.length > 1 ? parts : [words];
}
