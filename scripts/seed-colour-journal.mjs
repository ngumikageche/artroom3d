/**
 * Loads the Colour Journal's six posts into the shop's RegEx as blog posts (Website Manager -> Blog).
 *
 * Run once, as someone who can write posts in the kizazi workspace, with a dashboard sign-in token:
 *
 *   REGEX_API=https://api.regisamtech.co.ke REGEX_TENANT=kizazi REGEX_TOKEN=... node scripts/seed-colour-journal.mjs
 *   ... node scripts/seed-colour-journal.mjs --apply
 *
 * Without --apply it lists what it would send and sends nothing. A post whose title the shop
 * already has is skipped, so running it twice adds nothing. Cover pictures are the owner's to add.
 */
import { POSTS, regexPost } from "./colour-journal-posts.mjs";

const api = String(process.env.REGEX_API || "").replace(/\/+$/, "");
const tenant = process.env.REGEX_TENANT || "kizazi";
const token = process.env.REGEX_TOKEN || "";
const apply = process.argv.includes("--apply");
if (!api || !token) {
  console.error("Set REGEX_API and REGEX_TOKEN (and REGEX_TENANT if not kizazi).");
  process.exit(1);
}
const headers = { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${token}`, "X-Tenant": tenant };

const listing = await fetch(`${api}/blogs?per_page=200`, { headers });
if (!listing.ok) {
  console.error(`Could not list the shop's posts: ${listing.status} ${await listing.text()}`);
  process.exit(1);
}
const answer = await listing.json();
const existing = new Set((answer.blogs || answer.items || answer || []).map((blog) => String(blog.title || "").trim().toLowerCase()));

for (const post of POSTS) {
  if (existing.has(post.title.toLowerCase())) {
    console.log(`skip    ${post.title} (already there)`);
    continue;
  }
  if (!apply) {
    console.log(`would add  ${post.title}`);
    continue;
  }
  const sent = await fetch(`${api}/blogs`, { method: "POST", headers, body: JSON.stringify(regexPost(post)) });
  console.log(`${sent.ok ? "added  " : `FAILED ${sent.status}`} ${post.title}${sent.ok ? "" : `: ${await sent.text()}`}`);
}
if (!apply) console.log("\nNothing was sent. Add --apply to send.");
