// Kizazi is one brand; the second-branch tests (Anaya, route order between two branches, choosing between branches) were reduced to the one studio branch.
import assert from "node:assert/strict";
import test from "node:test";
import { branchesFrom, branchView, collectionBranch, displayPhone, hoursText, openingHours, openStatus, telNumber } from "./branches.mjs";

// Wednesday 4 November 2026 in Nairobi (UTC+3, no daylight saving).
const at = (hhmm, date = "2026-11-04") => Date.parse(`${date}T${hhmm}:00+03:00`);
const EVERY_DAY = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [day, [["08:00", "21:00"]]]));

test("Kenyan numbers are read in every usual spelling", () => {
  for (const spelling of ["0745 807 314", "0745807314", "+254 745 807 314", "254745807314", "745807314"]) {
    assert.equal(telNumber(spelling), "+254745807314", spelling);
    assert.equal(displayPhone(spelling), "0745 807 314", spelling);
  }
  assert.equal(telNumber("020 123"), "");
  assert.equal(displayPhone("Call the shop"), "Call the shop");
});

test("opening hours keep only periods that make sense", () => {
  assert.equal(openingHours(null), null);
  assert.equal(openingHours({}), null);
  const week = openingHours({ mon: [["21:00", "08:00"], ["08:00", "21:00"], ["8am", "9pm"]], tue: "08:00-21:00" });
  assert.deepEqual(week.mon, [[480, 1260]]);
  assert.deepEqual(week.tue, []);
});

test("open or closed is worked out in Nairobi time", () => {
  const week = openingHours(EVERY_DAY);
  assert.deepEqual(openStatus(week, at("12:00")), { open: true, label: "Open now · until 9pm" });
  assert.deepEqual(openStatus(week, at("07:30")), { open: false, label: "Closed · opens 8am" });
  assert.deepEqual(openStatus(week, at("21:00")), { open: false, label: "Closed · opens tomorrow 8am" });
  // 05:30 UTC is 08:30 in Nairobi: open, whatever the server's own zone.
  assert.equal(openStatus(week, Date.parse("2026-11-04T05:30:00Z")).open, true);
  assert.deepEqual(openStatus(null, at("12:00")), { open: null, label: null });
});

test("a shop closed on Sunday says when it opens next", () => {
  const week = openingHours({ ...EVERY_DAY, sun: [] });
  // Saturday 7 November, 22:00.
  assert.deepEqual(openStatus(week, at("22:00", "2026-11-07")), { open: false, label: "Closed · opens Monday 8am" });
});

test("hours are written the way people say them", () => {
  assert.equal(hoursText(openingHours(EVERY_DAY)), "Every day, 8am to 9pm");
  assert.equal(
    hoursText(openingHours({ ...EVERY_DAY, sun: [["10:00", "16:00"]] })),
    "Mon to Sat, 8am to 9pm; Sun, 10am to 4pm",
  );
  assert.equal(hoursText(openingHours({ ...EVERY_DAY, sat: [], sun: [] })), "Mon to Fri, 8am to 9pm; Sat and Sun, closed");
  assert.equal(hoursText(null), null);
});

const KIZAZI = {
  id: 1,
  code: "kizazi",
  name: "Kizazi",
  town: "Nairobi",
  place: "Studio",
  phone: "0745807314",
  whatsapp: "0745807314",
  opening_hours: EVERY_DAY,
  payment: { till_number: "9006125", paybill_number: "522533", paybill_account: "8134478", prompt: true },
  takes_orders: true,
};
const BARE = { id: 2, code: "kizazi", name: "Kizazi", phone: "0727 832 876", payment: { till_number: "5845981" } };

test("a branch is drawn from its own record, and only what it published", () => {
  const view = branchView(KIZAZI, { homeKey: "kizazi", now: at("12:00") });
  assert.equal(view.telHref, "tel:+254745807314");
  assert.equal(view.whatsappHref, "https://wa.me/254745807314");
  assert.deepEqual(view.mpesa, { buyGoods: "9006125", paybill: { number: "522533", account: "8134478" }, prompt: true });
  assert.equal(view.status.label, "Open now · until 9pm");
  assert.equal(view.isHome, true);

  const bare = branchView(BARE, { homeKey: "kizazi", now: at("12:00") });
  assert.equal(bare.mpesa.paybill, null);
  assert.equal(bare.mpesa.prompt, false);
  assert.equal(bare.whatsappHref, null, "no WhatsApp number was published");
  assert.deepEqual(bare.status, { open: null, label: null }, "no hours were published");
});

test("a till or paybill that is not a number is not shown", () => {
  const view = branchView({ ...BARE, payment: { till_number: "58459<script>", paybill_number: "" } });
  assert.equal(view.mpesa.buyGoods, null);
  assert.equal(view.mpesa.paybill, null);
});

test("unknown branch codes are left out", () => {
  const payload = { stores: [{ code: "warehouse", name: "Store room" }, KIZAZI, { name: "No code" }] };
  assert.deepEqual(branchesFrom(payload).map((branch) => branch.code), ["kizazi"]);
  assert.deepEqual(branchesFrom(null), []);
});

test("the collection branch is the studio's, unless it takes no orders", () => {
  const branches = branchesFrom({ stores: [KIZAZI] });
  assert.equal(collectionBranch(branches, "kizazi", "kizazi").code, "kizazi");
  assert.equal(collectionBranch(branches, "gone", "kizazi").code, "kizazi");
  assert.equal(collectionBranch([], "kizazi", "kizazi"), null);
});
