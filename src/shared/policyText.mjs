/**
 * A policy as the shop types it in RegEx (Website Manager → Terms): plain
 * text, with no markup to learn. This reads the shape a person gives it:
 *
 *   - a block (text between blank lines) that is one short line with no full
 *     stop at the end is a heading ("Your rights", "3. Who sees it");
 *     a leading "1." or "3)" is dropped, the page numbers nothing itself;
 *   - lines starting "- ", "• " or "* " are a list;
 *   - a heading line directly followed by more lines is the heading, then
 *     those lines;
 *   - "Last updated: …" as the first line is the date, shown apart;
 *   - anything else is a paragraph, its single line breaks kept.
 *
 * A policy written as plain paragraphs comes out exactly as before.
 */

const HEADING_MAX = 80;
const BULLET = /^\s*(?:[-•*])\s+/;
const UPDATED = /^(last updated|updated|effective)\b[^\n]{0,60}$/i;

function isHeadingLine(line) {
  const text = line.trim();
  if (!text || text.length > HEADING_MAX) return false;
  if (BULLET.test(text)) return false;
  if (/[.,;:!?]$/.test(text)) return false;
  // A line made only of a number or a symbol is not a title.
  return /[A-Za-z]/.test(text);
}

function headingText(line) {
  return line.trim().replace(/^\d{1,2}\s*[.)]\s+/, "");
}

/** A short, stable id for a heading, for the contents list's links. */
export function headingId(text, taken = new Set()) {
  const base =
    String(text)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "section";
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/** Lines into paragraphs and lists, in order. */
function bodyBlocks(lines) {
  const blocks = [];
  let list = null;
  let para = null;
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) continue;
    if (BULLET.test(line)) {
      para = null;
      if (!list) {
        list = { type: "list", items: [] };
        blocks.push(list);
      }
      list.items.push(line.replace(BULLET, "").trim());
    } else {
      list = null;
      if (!para) {
        para = { type: "paragraph", lines: [] };
        blocks.push(para);
      }
      para.lines.push(line.trim());
    }
  }
  return blocks;
}

/**
 * The policy's parts: { updated, blocks } where each block is
 * { type: "heading", text, id } | { type: "paragraph", lines } | { type: "list", items }.
 */
export function readPolicy(text) {
  const chunks = String(text || "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((chunk) => chunk.split("\n").filter((line) => line.trim()))
    .filter((lines) => lines.length);

  let updated = "";
  if (chunks.length && chunks[0].length === 1 && UPDATED.test(chunks[0][0].trim())) {
    updated = chunks.shift()[0].trim();
  }

  const taken = new Set();
  const blocks = [];
  for (const lines of chunks) {
    if (isHeadingLine(lines[0]) && (lines.length > 1 || chunks.length > 1)) {
      // A one-line block on its own, or the first line of a block, read as a title.
      const title = headingText(lines[0]);
      blocks.push({ type: "heading", text: title, id: headingId(title, taken) });
      blocks.push(...bodyBlocks(lines.slice(1)));
    } else {
      blocks.push(...bodyBlocks(lines));
    }
  }
  return { updated, blocks };
}

/** The headings, for an "On this page" list; empty for a policy too short to need one. */
export function policyContents(policy, minimum = 3) {
  const headings = (policy?.blocks || []).filter((block) => block.type === "heading");
  return headings.length >= minimum ? headings : [];
}
