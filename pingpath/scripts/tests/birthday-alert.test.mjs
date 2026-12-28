// What the birthday alerts say, with invented people.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { birthdayAlert, nextBirthdayAlert, alertClock } = await load("src/lib/birthdayAlert.ts");
const occ = (label, month, day, more = {}) => ({ kind: "birthday", source: "calendar", contact_id: null, label, month, day, year: null, dismissed: false, last_wished_year: null, contact: null, ...more });
const sunday = { y: 2026, m: 12, d: 27 };
const monday = { y: 2026, m: 12, d: 28 };

test("a weekday names whoever has a birthday that day, and is quiet otherwise", () => {
  assert.equal(birthdayAlert([occ("Ana Reyes", 12, 29)], monday), null);
  assert.deepEqual(birthdayAlert([occ("Ana Reyes", 12, 28, { year: 1990 })], monday), { kind: "day", title: "Today is Ana Reyes's birthday", body: "Turning 36. Tap to open PingPath.", names: 1 });
  const two = birthdayAlert([occ("Dan Smith", 12, 28), occ("Ana Reyes", 12, 28, { year: 1990 })], monday);
  assert.equal(two.title, "2 birthdays today");
  assert.equal(two.body, "Ana Reyes (36), Dan Smith");
});

test("Sunday covers Sunday to Saturday in one alert, across New Year", () => {
  const a = birthdayAlert([occ("Ana Reyes", 12, 27), occ("Dan Smith", 1, 2, { year: 2000 }), occ("Leo Park", 1, 2), occ("Too Late", 1, 3)], sunday);
  assert.equal(a.kind, "week");
  assert.equal(a.title, "3 birthdays this week");
  assert.equal(a.body, "Today: Ana Reyes\nSat, Jan 2: Dan Smith (27), Leo Park");
  assert.equal(birthdayAlert([occ("Too Late", 1, 3)], sunday), null);
});

test("leaves out ignored, already wished, do not contact, other dates and doubles", () => {
  const contact = { full_name: "Ana Reyes", status: "active" };
  const list = [
    occ("Ana R", 12, 28, { contact_id: "a", contact }),
    occ("", 3, 3, { source: "manual", contact_id: "a", contact }),
    occ("Ignored", 12, 28, { dismissed: true }),
    occ("Wished", 12, 28, { last_wished_year: 2026 }),
    occ("Quiet", 12, 28, { contact_id: "q", contact: { full_name: "Quiet", status: "do_not_contact" } }),
    occ("Orphan", 12, 28, { source: "manual" }),
    occ("Couple", 12, 28, { kind: "anniversary" }),
    occ("ana reyes", 12, 28),
  ];
  assert.equal(birthdayAlert(list, monday).title, "Today is Ana Reyes's birthday");
  assert.equal(birthdayAlert([list[1]], { y: 2027, m: 3, d: 3 }).names, 1);
});

test("Feb 29 falls on Feb 28 in other years, like Home", () => {
  assert.equal(birthdayAlert([occ("Ana Reyes", 2, 29)], { y: 2027, m: 2, d: 27 }), null);
  assert.equal(birthdayAlert([occ("Ana Reyes", 2, 29)], { y: 2027, m: 2, d: 26 }), null);
  assert.equal(birthdayAlert([occ("Ana Reyes", 2, 29)], { y: 2029, m: 2, d: 28 }).names, 1);
  assert.equal(birthdayAlert([occ("Ana Reyes", 2, 29)], { y: 2028, m: 2, d: 28 }), null);
  assert.equal(birthdayAlert([occ("Ana Reyes", 2, 29)], { y: 2028, m: 2, d: 29 }).names, 1);
});

test("a very long list still fits in a push message", () => {
  const a = birthdayAlert(Array.from({ length: 300 }, (_, i) => occ(`Sample Persón ${i}`, 12, 28)), monday);
  assert.ok(new TextEncoder().encode(JSON.stringify(a)).length < 3500);
  assert.match(a.body, /and \d+ more in PingPath$/);
});

test("the clock is Eastern, winter and summer, and the next alert skips one that already went", () => {
  assert.deepEqual(alertClock(new Date("2026-12-28T03:31:00Z")), { day: { y: 2026, m: 12, d: 27 }, hour: 22 });
  assert.equal(alertClock(new Date("2027-07-01T13:00:00Z")).hour, 9);
  const list = [occ("Ana Reyes", 12, 28), occ("Dan Smith", 12, 30)];
  assert.equal(nextBirthdayAlert(list, new Date("2026-12-28T13:59:00Z")).day.d, 28);
  assert.equal(nextBirthdayAlert(list, new Date("2026-12-28T14:00:00Z")).day.d, 30);
  assert.equal(nextBirthdayAlert([]), null);
});
