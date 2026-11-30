/**
 * "4 November 2026": the day an article was posted, in Nairobi, written the
 * same way on the server and in the browser so the page does not change when
 * the browser takes it over. "" for a date that cannot be read.
 */
const FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Africa/Nairobi",
});

export function postedOn(value) {
  const time = Date.parse(String(value || ""));
  return Number.isFinite(time) ? FORMAT.format(new Date(time)) : "";
}
