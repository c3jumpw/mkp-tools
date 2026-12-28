// Comparing a pasted list with contacts and birthdays already held. Invented people.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { buildMatcher } = await load("src/lib/birthdayMatch.ts");
const c = (id, full_name, nickname = null) => ({ id, full_name, nickname, phone: null });
const h = (contact_id, label, month, day, dismissed = false) => ({ contact_id, label, month, day, dismissed });
const match = buildMatcher(
  [c("1", "José Núñez"), c("2", "Ana Reyes"), c("3", "Ana Reyes"), c("4", "Dan Smith Jr", "Danny"), c("5", "Maria"), c("6", "Maria Lopez Garcia")],
  [h("1", "Jose Nunez", 1, 5), h(null, "Leo Park", 2, 2), h(null, "Maria", 3, 3), h(null, "Old Friend", 4, 4, true)]
);
const row = (name, month, day) => ({ name, month, day, year: null });

test("same name and day is a repeat, linked or not, accents aside", () => {
  assert.equal(match(row("Jose Nunez", 1, 5)).repeat.name, "José Núñez");
  assert.equal(match(row("LEO PARK", 2, 2)).repeat.name, "Leo Park");
  assert.equal(match(row("Old Friend", 4, 4)).repeat.ignored, true);
});
test("same name, another day is pointed out, not merged", () => {
  const m = match(row("José Núñez", 6, 6));
  assert.equal(m.repeat, null);
  assert.deepEqual(m.differs, { name: "José Núñez", month: 1, day: 5 });
  assert.deepEqual(m.people[0].has, { month: 1, day: 5 });
});
test("likely people: every exact name, then longer or shorter versions; a first name alone isn't enough", () => {
  assert.deepEqual(match(row("Ana Reyes", 5, 5)).people.map((p) => [p.id, p.exact]), [["2", true], ["3", true]]);
  assert.deepEqual(match(row("Dan Smith", 5, 5)).people.map((p) => [p.id, p.exact]), [["4", false]]);
  assert.deepEqual(match(row("Maria Lopez", 5, 5)).people.map((p) => p.id), ["6"]);
  assert.deepEqual(match(row("Maria Kim", 5, 5)).people, []);
});
test("a shorter name on the same day is mentioned", () => {
  assert.equal(match(row("Maria Lopez", 3, 3)).sameDay, "Maria");
});
