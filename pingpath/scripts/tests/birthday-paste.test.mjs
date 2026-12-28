// Invented lists in the shapes a copied birthdays page can take. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { readBirthdayText, readBirthdayData, mergeResults } = await load("src/lib/birthdayPaste.ts");
const today = new Date(2026, 11, 28);
const read = (text, order) => readBirthdayText(text, { today, order });
const flat = (r) => r.rows.map((x) => `${x.name} ${x.month}/${x.day}${x.year ? "/" + x.year : ""}`);

test("one person per line, many date styles", () => {
  const r = read(`Maria Lopez (1/5)
Dan Smith, January 6
Ana-Lucía O'Neil - Jan 7, 1990
8 January: Sam Ortiz
Leo Park's birthday is on January 9th
Mon, Jan 11 Priya Raman
Tom Avery\tJanuary 12
Grace Kim,1991-01-13
🎂 Rose Ellis Bday Jan 14 🎉
José Núñez 1/15/88`);
  assert.deepEqual(flat(r), ["Maria Lopez 1/5", "Dan Smith 1/6", "Ana-Lucía O'Neil 1/7/1990", "Sam Ortiz 1/8", "Leo Park 1/9", "Priya Raman 1/11", "Tom Avery 1/12", "Grace Kim 1/13/1991", "Rose Ellis 1/14", "José Núñez 1/15/1988"]);
  assert.equal(r.unread.length, 0);
});

test("people named after months stay people", () => {
  assert.deepEqual(flat(read("May Chen, May 5\nApril Johnson\nMarch 9\nAugust Wilson (6/2)\nJune Carter June 3")), ["May Chen 5/5", "August Wilson 6/2", "June Carter 6/3", "April Johnson 3/9"]);
});

test("name, then the date on the next line, with buttons around it", () => {
  const r = read(`Facebook
Birthdays
Upcoming birthdays
Maria Lopez
Friday, January 1
Write on Maria's timeline
Dan Smith
Saturday, January 2
32 years old
Write a birthday wish...
Ana Reyes
Sunday, January 3`);
  assert.deepEqual(flat(r), ["Maria Lopez 1/1", "Dan Smith 1/2", "Ana Reyes 1/3"]);
  assert.equal(r.order.value, "name-first");
  assert.equal(r.order.sure, true);
  assert.equal(r.unread.length, 0);
});

test("a date with several names under it", () => {
  const r = read("January 5\nMaria Lopez\nDan Smith\n\nJanuary 6\nAna Reyes");
  assert.deepEqual(flat(r), ["Maria Lopez 1/5", "Dan Smith 1/5", "Ana Reyes 1/6"]);
  assert.equal(r.order.value, "date-first");
  assert.ok(r.order.sure);
});

test("a list that could be read either way says so instead of shifting everyone by one", () => {
  const text = "Your Name\nJanuary 5\nMaria Lopez\nJanuary 6\nDan Smith\nJanuary 7\nAna Reyes";
  const r = read(text);
  assert.equal(r.order.sure, false);
  assert.equal(r.order.samples["name-first"].name, "Your Name");
  assert.equal(r.order.samples["date-first"].name, "Maria Lopez");
  assert.deepEqual(flat(read(text, "date-first")), ["Maria Lopez 1/5", "Dan Smith 1/6", "Ana Reyes 1/7"]);
  assert.deepEqual(read(text, "date-first").unread.map((u) => u.text), ["Your Name"]);
});

test("blank lines settle the order", () => {
  const r = read("Maria Lopez\nJanuary 5\n\nDan Smith\nJanuary 6\n\nAna Reyes");
  assert.equal(r.order.value, "name-first");
  assert.ok(r.order.sure);
  assert.deepEqual(r.unread.map((u) => u.text), ["Ana Reyes"]);
});

test("month headings with a day beside each name", () => {
  assert.deepEqual(flat(read("January\n5 Maria Lopez\n6. Dan Smith\nFebruary\nAna Reyes 14\n\nMarch 2027\nLeo Park\n3")), ["Maria Lopez 1/5", "Dan Smith 1/6", "Ana Reyes 2/14", "Leo Park 3/3"]);
});

test("names with no day are shown, with their month", () => {
  const r = read("January\nMaria Lopez, Dan Smith and 12 others\nFebruary\nAna Reyes");
  assert.equal(r.rows.length, 0);
  assert.deepEqual(r.unread.map((u) => [u.text, u.month]), [["Maria Lopez, Dan Smith and 12 others", 1], ["Ana Reyes", 2]]);
});

test("today's birthdays use today's date and say so", () => {
  const r = read("Today's birthdays\nMaria Lopez\n34 years old\nUpcoming birthdays\nDan Smith\nDecember 30");
  assert.deepEqual(new Set(flat(r)), new Set(["Maria Lopez 12/28", "Dan Smith 12/30"]));
  assert.equal(r.rows.find((x) => x.name === "Maria Lopez").relative, true);
});

test("several people on one line, and a date heading a line of names", () => {
  assert.deepEqual(flat(read("Maria Lopez (1/5), Dan Smith (1/6)")), ["Maria Lopez 1/5", "Dan Smith 1/6"]);
  assert.deepEqual(flat(read("January 5: Maria Lopez, Dan Smith and Ana Reyes")), ["Maria Lopez 1/5", "Dan Smith 1/5", "Ana Reyes 1/5"]);
});

test("day-first numbers are noticed", () => {
  assert.deepEqual(flat(read("Maria Lopez (5/1)\nDan Smith (25/1)")), ["Maria Lopez 1/5", "Dan Smith 1/25"]);
  assert.deepEqual(flat(read("Maria Lopez (5/1)\nDan Smith (1/25)")), ["Maria Lopez 5/1", "Dan Smith 1/25"]);
});

test("nothing is dropped silently", () => {
  const text = "Maria Lopez Feb 30\nxx99 ???\nDan Smith January 5\nJanuary 9\nhttps://example.com/a/b";
  const r = read(text);
  assert.deepEqual(flat(r), ["Dan Smith 1/5"]);
  assert.equal(r.rows.length + r.unread.length + r.skipped.length, 5);
  assert.equal(r.unread.length, 4);
});

test("a birth year is kept, this coming year isn't one", () => {
  assert.deepEqual(flat(read("Maria Lopez, January 5, 2027\nDan Smith, January 6, 1979")), ["Maria Lopez 1/5", "Dan Smith 1/6/1979"]);
});

test("repeats in the list count once", () => {
  assert.deepEqual(flat(read("Maria Lopez (1/5)\nmaria lopez, January 5, 1990\nMaria Lopez (2/5)")), ["Maria Lopez 1/5/1990", "Maria Lopez 2/5"]);
});

test("people saved as data inside a page", () => {
  const page = `x({"edges":[{"node":{"id":"1","name":"Mar\\u00eda L\\u00f3pez","birthdate":{"day":5,"month":1,"year":1990},"p":{"a":1}}},{"node":{"birthdate":{"year":null,"month":2,"day":29},"name":"Dan {Smith}"}},{"node":{"name":"No Date","birthdate":null}}]})`;
  assert.deepEqual(readBirthdayData(page, 2026).map((r) => [r.name, r.month, r.day, r.year]), [["María López", 1, 5, 1990], ["Dan {Smith}", 2, 29, null]]);
});

test("a second reading fills in names the first had no date for", () => {
  const r = mergeResults([read("Maria Lopez\nDan Smith"), read("Maria Lopez (1/5)")]);
  assert.deepEqual(flat(r), ["Maria Lopez 1/5"]);
  assert.deepEqual(r.unread.map((u) => u.text), ["Dan Smith"]);
});
