/**
 * Reads the shop's API through this site's /api (which adds the key), as the
 * loaders expect: the data of a 200, null for a 404, and an error for
 * anything else, so a page that cannot be read is loaded whole instead.
 */
export async function browserRead(path) {
  const response = await fetch(`/api${path}`, { headers: { Accept: "application/json" }, credentials: "same-origin" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The shop answered ${response.status}`);
  return response.json();
}
