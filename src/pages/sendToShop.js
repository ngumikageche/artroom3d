/**
 * The pages' own calls to the shop's API, through this site's /api (which
 * adds the key): sending a form, and reading an order back.
 *
 * Both answer `{ ok, status, data, error }` and never throw. `error` is the
 * shop's own sentence when it gave one ("Choose the branch you will collect
 * from"), so a page can show the customer exactly what was wrong, and a plain
 * sentence of ours when it did not answer at all.
 */

const UNREACHABLE = "We could not reach the studio. Check your connection and try again.";

function fallbackFor(status) {
  if (status === 413) return "That file is too large to send. Please choose one under 8 MB.";
  if (status === 429) return "Too many tries in a short time. Please wait a minute and try again.";
  if (status >= 500) return "The studio's service did not answer. Please try again in a moment.";
  return "That did not go through. Please check the details and try again.";
}

async function answerOf(response) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (response.ok) return { ok: true, status: response.status, data, error: "" };
  const said = String(data?.error || data?.message || "").trim();
  return { ok: false, status: response.status, data, error: said || fallbackFor(response.status) };
}

/** POST (or `method`, such as PATCH) a JSON body to /api<path>. */
export async function sendToShop(path, body, method = "POST") {
  try {
    const response = await fetch(`/api${path}`, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    return await answerOf(response);
  } catch {
    return { ok: false, status: 0, data: null, error: UNREACHABLE };
  }
}

/** GET /api<path>, keeping the shop's sentence when it refuses (unlike browserRead, which only says 404). */
export async function askShop(path) {
  try {
    const response = await fetch(`/api${path}`, {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    });
    return await answerOf(response);
  } catch {
    return { ok: false, status: 0, data: null, error: UNREACHABLE };
  }
}
