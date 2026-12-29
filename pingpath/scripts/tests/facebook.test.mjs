// Facebook links as people paste them. Invented people.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { cleanFacebook, facebookProfileUrl } = await load("src/lib/facebook.ts");

test("usernames, links and numbers all end up as the short form", () => {
  for (const [given, kept] of [
    ["jordan.ellis.5", "jordan.ellis.5"],
    ["@jordan.ellis.5 ", "jordan.ellis.5"],
    ["https://www.facebook.com/jordan.ellis.5?__tn__=%2Cd", "jordan.ellis.5"],
    ["m.facebook.com/jordan.ellis.5/", "jordan.ellis.5"],
    ["https://facebook.com/profile.php?id=100012345", "100012345"],
    ["https://www.facebook.com/people/Jordan-Ellis/100012345/", "100012345"],
    ["https://www.facebook.com/share/1AbCdEf/?mibextid=x", "share/1AbCdEf"],
  ])
    assert.equal(cleanFacebook(given), kept, given);
});
test("anything that isn't a Facebook profile is refused", () => {
  for (const bad of ["", null, "Jordan Ellis", "https://example.com/jordan", "https://facebook.com.example.com/x.y.z", "https://facebook.com/", "javascript:alert(1)//facebook.com"])
    assert.equal(cleanFacebook(bad), null, String(bad));
});
test("the button opens the right address", () => {
  assert.equal(facebookProfileUrl("jordan.ellis.5"), "https://www.facebook.com/jordan.ellis.5");
  assert.equal(facebookProfileUrl("100012345"), "https://www.facebook.com/profile.php?id=100012345");
});
