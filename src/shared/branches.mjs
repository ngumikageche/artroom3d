/**
 * The two pharmacies as the pages draw them, read from RegEx's branches.
 *
 * GET /public/stores lists the shop's branches. Each pharmacy is one branch,
 * found by its code (`tenara`, `anaya`; the brand's `store` in brands.mjs).
 * Everything a customer acts on (the phone number to call, the till to pay,
 * whether the pharmacy is open) comes from that record and nothing else: a
 * value the shop has not published is null, and the line that would show it
 * is left out rather than filled in.
 */
import { BRANDS, BRAND_KEYS } from "./brands.mjs";
import { listOf } from "./catalog.mjs";
import { normalizeSpace, safeHttpUrl, whatsappDigits } from "./text.mjs";

export const NAIROBI = "Africa/Nairobi";
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "+254745807314" for a Kenyan number written any of the usual ways, or "". */
export function telNumber(phone = "") {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  if (/^\+254[17]\d{8}$/.test(digits)) return digits;
  if (/^254[17]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^0[17]\d{8}$/.test(digits)) return `+254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `+254${digits}`;
  return "";
}

/** "0745 807 314" from any spelling of a Kenyan mobile number; other text as given. */
export function displayPhone(phone = "") {
  const tel = telNumber(phone);
  if (!tel) return normalizeSpace(phone);
  const local = `0${tel.slice(4)}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

/** Minutes after midnight for "08:30", or null. */
function minutes(value) {
  const match = TIME.exec(String(value || "").trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * A week of opening hours as RegEx stores it ({ mon: [["08:00", "21:00"]], ... }),
 * cleaned: only well-formed periods, each opening before it closes. Null when
 * the shop has not set any.
 */
export function openingHours(value) {
  if (!value || typeof value !== "object") return null;
  const week = {};
  let any = false;
  for (const day of DAYS) {
    const periods = Array.isArray(value[day]) ? value[day] : [];
    week[day] = periods
      .map((period) => (Array.isArray(period) ? [minutes(period[0]), minutes(period[1])] : [null, null]))
      .filter(([open, close]) => open !== null && close !== null && open < close)
      .sort((a, b) => a[0] - b[0]);
    if (week[day].length) any = true;
  }
  return any ? week : null;
}

/** The day and minute it is in Nairobi at `now`. */
export function nairobiClock(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: NAIROBI,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  const day = part("weekday").slice(0, 3).toLowerCase();
  return { day: DAYS.includes(day) ? day : "mon", minute: Number(part("hour")) * 60 + Number(part("minute")) };
}

/** "8am", "8:30am", "9pm", "noon". */
export function clockText(minute) {
  if (minute === 12 * 60) return "noon";
  const hour = Math.floor(minute / 60) % 24;
  const mins = minute % 60;
  const suffix = hour < 12 ? "am" : "pm";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return mins ? `${twelve}:${String(mins).padStart(2, "0")}${suffix}` : `${twelve}${suffix}`;
}

/**
 * Whether a pharmacy is open at `now`, as words: { open, label }.
 * `open` is null when the hours are not known, and then so is `label`.
 */
export function openStatus(week, now = Date.now()) {
  if (!week) return { open: null, label: null };
  const { day, minute } = nairobiClock(now);
  const today = week[day] || [];
  const current = today.find(([open, close]) => minute >= open && minute < close);
  if (current) return { open: true, label: `Open now · until ${clockText(current[1])}` };
  const later = today.find(([open]) => open > minute);
  if (later) return { open: false, label: `Closed · opens ${clockText(later[0])}` };
  const index = DAYS.indexOf(day);
  for (let step = 1; step <= 7; step += 1) {
    const next = DAYS[(index + step) % 7];
    const first = (week[next] || [])[0];
    if (first) {
      const when = step === 1 ? "tomorrow" : nextDayName(next);
      return { open: false, label: `Closed · opens ${when} ${clockText(first[0])}` };
    }
  }
  return { open: false, label: "Closed" };
}

function nextDayName(day) {
  return { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" }[day];
}

/** "Every day, 8am to 9pm", "Mon to Sat, 8am to 9pm; Sun, 10am to 4pm", or null. */
export function hoursText(week) {
  if (!week) return null;
  const order = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const short = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
  const describe = (periods) => periods.map(([open, close]) => `${clockText(open)} to ${clockText(close)}`).join(" and ");
  const runs = [];
  for (const day of order) {
    const text = (week[day] || []).length ? describe(week[day]) : "closed";
    const last = runs[runs.length - 1];
    if (last && last.text === text) last.days.push(day);
    else runs.push({ text, days: [day] });
  }
  if (runs.length === 1) return runs[0].text === "closed" ? null : `Every day, ${runs[0].text}`;
  return runs
    .map(({ text, days }) => {
      const span = days.length === 1 ? short[days[0]] : days.length === 2 ? `${short[days[0]]} and ${short[days[1]]}` : `${short[days[0]]} to ${short[days[days.length - 1]]}`;
      return `${span}, ${text}`;
    })
    .join("; ");
}

/** The M-Pesa details a branch publishes, or nulls. */
function mpesaOf(store = {}) {
  const payment = store.payment && typeof store.payment === "object" ? store.payment : {};
  const digits = (value) => {
    const text = String(value ?? "").replace(/\s+/g, "");
    return /^\d{5,10}$/.test(text) ? text : null;
  };
  const buyGoods = digits(payment.till_number);
  const paybillNumber = digits(payment.paybill_number);
  const account = normalizeSpace(payment.paybill_account).slice(0, 40);
  return {
    buyGoods,
    paybill: paybillNumber ? { number: paybillNumber, account: account || null } : null,
    prompt: Boolean(payment.prompt),
  };
}

/**
 * One RegEx branch as the pages draw it (docs/ui-contract.md, "Branch"), or
 * null when the record has no code this site knows.
 */
export function branchView(store = {}, { homeKey = "", now = Date.now() } = {}) {
  const code = normalizeSpace(store.code).toLowerCase();
  if (!BRAND_KEYS.includes(code)) return null;
  const brand = BRANDS[code];
  const week = openingHours(store.opening_hours);
  const phone = displayPhone(store.phone);
  const tel = telNumber(store.phone);
  const whatsapp = whatsappDigits(store.whatsapp || "");
  const latitude = Number(store.latitude);
  const longitude = Number(store.longitude);
  const hasPoint = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0);
  return {
    id: store.id ?? null,
    code,
    name: normalizeSpace(store.name) || brand.name,
    shortName: brand.shortName,
    town: normalizeSpace(store.town) || brand.town,
    place: normalizeSpace(store.place) || null,
    address: normalizeSpace(store.address) || null,
    phone: phone || null,
    telHref: tel ? `tel:${tel}` : null,
    whatsappHref: whatsapp ? `https://wa.me/${whatsapp}` : null,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(store.email || "").trim()) ? String(store.email).trim() : null,
    status: openStatus(week, now),
    hoursText: hoursText(week) || normalizeSpace(store.hours) || null,
    hours: week,
    mpesa: mpesaOf(store),
    takesOrders: store.takes_orders !== false,
    licence: normalizeSpace(store.licence_number) || null,
    mapHref: hasPoint
      ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
      : safeHttpUrl(store.map_url) || null,
    photo: safeHttpUrl(store.photo_url || store.image_url) || null,
    isHome: code === homeKey,
  };
}

/**
 * Both pharmacies, in route order (Tenara at Ruiru, then Anaya at Juja), from
 * a /public/stores answer. A branch RegEx does not list is missing, not
 * invented: the page then offers only the pharmacy it has.
 */
export function branchesFrom(payload, { homeKey = "", now = Date.now() } = {}) {
  const views = listOf(payload, "stores")
    .map((store) => branchView(store, { homeKey, now }))
    .filter(Boolean);
  return BRAND_KEYS.map((key) => views.find((view) => view.code === key)).filter(Boolean);
}

/** The branch a customer collects from: their choice when it still exists, else the address's own. */
export function collectionBranch(branches = [], chosen = "", homeKey = "") {
  const usable = branches.filter((branch) => branch.takesOrders);
  return usable.find((branch) => branch.code === chosen) || usable.find((branch) => branch.code === homeKey) || usable[0] || null;
}
