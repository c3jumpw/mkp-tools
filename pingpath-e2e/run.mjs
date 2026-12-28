import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { USER } from "./mock.mjs";
const APP = "http://localhost:3000", MOCK = "http://localhost:54321", OUT = process.env.OUT || "pictures";
fs.mkdirSync(OUT, { recursive: true });
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 86400;
const token = `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub: USER.id, exp, role: "authenticated" })}.c2ln`;
const session = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: exp, user: USER };
const cookies = [{ name: "sb-localhost-auth-token", value: "base64-" + b64u(session), domain: "localhost", path: "/" }];
const word = (n) => { let w = ""; for (let i = 0; i < 4; i++) { w += "abcdefghijklmnopqrstuvwxyz"[n % 26]; n = Math.floor(n / 26); } return w[0].toUpperCase() + w.slice(1); };
const db = () => fetch(MOCK + "/__db").then((r) => r.json());
const browser = await chromium.launch({ channel: "chromium" });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: "America/New_York", locale: "en-US" };
const problems = [];
async function open(opts = {}, init) {
  const ctx = await browser.newContext({ ...phone, ...opts }); await ctx.addCookies(cookies); if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.on("pageerror", (e) => problems.push("pageerror " + e.message)); page.on("console", (m) => m.type() === "error" && problems.push("console " + m.text().slice(0, 300)));
  page.on("response", (r) => r.status() >= 400 && problems.push(r.status() + " " + r.url()));
  return { ctx, page };
}
const shot = async (page, name, full = false) => { await page.waitForTimeout(250); await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (over > 0) problems.push(`${name}: ${over}px wider than the screen`); };
const step = async (name, fn) => { try { await fn(); console.log("ok   " + name); } catch (e) { console.log("FAIL " + name + "\n" + e.stack); problems.push("FAIL " + name); } };

const LIST = `Facebook
Search Facebook
Birthdays
Upcoming birthdays
Rosa Delgado
Tuesday, January 5
Write on Rosa's timeline
Maya Rodriguez
January 9
Ana Reyes
January 14
Omar Haddad
February 2
Leo Park
February 19
Dan Smith
March 3, 1988
Jordan Ellis
July 7
Theo Lindqvist, Bea Moreno and 3 others`;

await step("settings lists both", async () => { const { page, ctx } = await open(); await page.goto(APP + "/settings"); await page.getByText("Birthday alerts").waitFor(); await page.getByText("Add birthdays from a list").waitFor(); await shot(page, "settings"); await ctx.close(); });

await step("alerts: iPhone in Safari gets the Home Screen steps", async () => {
  const { page, ctx } = await open({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1", isMobile: true, hasTouch: true }, () => { delete window.PushManager; });
  await page.goto(APP + "/settings/alerts"); await page.getByText("First, put PingPath on your Home Screen").waitFor(); assert.equal(await page.getByRole("button", { name: "Turn on alerts" }).count(), 0); await shot(page, "alerts-iphone-setup"); await ctx.close();
});

await step("alerts: on, test, a real push shows, off", async () => {
  const { page, ctx } = await open({}, () => {
    // No push service in a test browser: hand back a made-up address, remembered until it's dropped.
    const made = () => ({ endpoint: localStorage.fakeSub, unsubscribe: async () => (localStorage.removeItem("fakeSub"), true), toJSON: () => ({ endpoint: localStorage.fakeSub, keys: { p256dh: "x", auth: "y" } }) });
    PushManager.prototype.subscribe = async (o) => { if (!o.userVisibleOnly || o.applicationServerKey.length !== 65) throw new Error("bad key"); localStorage.fakeSub = "https://fcm.googleapis.com/sample-" + Math.random(); return made(); };
    PushManager.prototype.getSubscription = async () => (localStorage.fakeSub ? made() : null);
  });
  await ctx.grantPermissions(["notifications"], { origin: APP });
  await page.goto(APP + "/settings/alerts"); await page.getByText("Off on this device", { exact: true }).waitFor(); await page.getByText("2 birthdays today").or(page.getByText("birthdays this week")).first().waitFor(); await shot(page, "alerts-off");
  await page.getByRole("button", { name: "Turn on alerts" }).click(); await page.getByText("On for this device").waitFor(); assert.equal((await db()).pingpath_push_subs.length, 1);
  await page.reload(); await page.getByText("On for this device").waitFor(); await shot(page, "alerts-on", true);
  await page.getByRole("button", { name: "Send a test" }).click(); await page.getByText("Test sent").waitFor();
  const cdp = await ctx.newCDPSession(page); let reg; cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => (reg = e.registrations.find((r) => r.scopeURL === APP + "/") || reg)); await cdp.send("ServiceWorker.enable"); await page.waitForTimeout(500);
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: APP, registrationId: reg.registrationId, data: JSON.stringify({ title: "2 birthdays today", body: "Jordan Ellis (32), Priya Raman", url: "/home", tag: "pingpath-birthdays" }) });
  await page.waitForTimeout(800);
  const seen = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.data.url])); assert.deepEqual(seen, [["2 birthdays today", "Jordan Ellis (32), Priya Raman", "/home"]]);
  await page.getByRole("button", { name: "Turn off" }).click(); await page.getByText("Off on this device", { exact: true }).waitFor(); assert.equal((await db()).pingpath_push_subs.length, 0); await ctx.close();
});

await step("sw.js loads signed out", async () => { const r = await fetch(APP + "/sw.js", { redirect: "manual" }); assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /javascript/); for (const f of ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"]) assert.equal((await fetch(`${APP}/${f}`)).status, 200, f); });

await step("picker: paste, tick, answer, add, undo", async () => {
  const { page, ctx } = await open(); const sent = []; page.on("request", (r) => r.method() === "POST" && sent.push(r.postData() || ""));
  await page.goto(APP + "/settings/birthdays"); await shot(page, "picker-empty");
  await page.locator("textarea").fill(LIST); await page.getByText("7 birthdays found").waitFor(); await page.getByText("1 already in PingPath").waitFor(); await page.getByRole("link", { name: "1 line to check" }).waitFor();
  assert.equal(await page.locator("#paste-list input:checked").count(), 0, "nothing ticked to start"); assert.equal(sent.length, 0, "nothing sent while reading");
  await page.getByText("PingPath has Mar 4 for Leo Park").waitFor(); assert.ok(await page.getByRole("checkbox", { name: /Maya Rodriguez/ }).isDisabled());
  for (const n of ["Rosa Delgado", "Ana Reyes", "Dan Smith"]) await page.getByRole("checkbox", { name: new RegExp(n) }).check();
  const add = page.getByRole("button", { name: "Add 3 birthdays" }); assert.ok(await add.isDisabled(), "waits for answers"); await page.getByText("2 people need an answer").waitFor(); await shot(page, "picker-list"); await page.evaluate(() => document.querySelector("#paste-found").scrollIntoView()); await shot(page, "picker-ticked");
  await page.getByRole("group", { name: "Who is Ana Reyes?" }).getByRole("button", { name: /640-1177/ }).click(); await page.getByRole("group", { name: "Who is Dan Smith?" }).getByRole("button", { name: "Someone new" }).click();
  const before = await db(); await add.click(); await page.getByText("3 birthdays added").waitFor(); await shot(page, "picker-done", true);
  const after = await db(); const ana = after.pingpath_contacts.find((x) => x.phone === "(555) 640-1177");
  assert.deepEqual(after.pingpath_occasions.filter((o) => !before.pingpath_occasions.some((b) => b.id === o.id)).map((o) => [after.pingpath_contacts.find((x) => x.id === o.contact_id).full_name, o.month, o.day, o.year]).sort(), [["Ana Reyes", 1, 14, null], ["Dan Smith", 3, 3, 1988], ["Rosa Delgado", 1, 5, null]]);
  assert.ok(after.pingpath_occasions.some((o) => o.contact_id === ana.id)); assert.equal(after.pingpath_contacts.length, before.pingpath_contacts.length + 2);
  assert.ok(!sent.join().includes("Omar Haddad") && !sent.join().includes("Lindqvist"), "unticked people never leave the page");
  const href = await page.getByRole("link", { name: /Rosa Delgado/ }).getAttribute("href"); assert.match(href, /^https:\/\/calendar\.google\.com\/calendar\/render\?.*Rosa\+Delgado\+Bday.*src=sample%40group/);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download calendar file" }).click()]); const ics = fs.readFileSync(await dl.path(), "utf8"); assert.equal(ics.match(/BEGIN:VEVENT/g).length, 3); assert.match(ics, /SUMMARY:Dan Smith Bday/); assert.match(ics, /Born 1988/);
  await page.getByRole("button", { name: "Undo" }).click(); await page.getByRole("button", { name: "Yes, undo" }).click(); await page.getByText("Taken back").waitFor();
  const last = await db(); assert.equal(last.pingpath_occasions.length, before.pingpath_occasions.length); assert.equal(last.pingpath_contacts.length, before.pingpath_contacts.length); await ctx.close();
});

await step("picker: two ways to read, fix a line, copied page, saved page", async () => {
  const { page, ctx } = await open(); await page.goto(APP + "/settings/birthdays"); const box = page.locator("textarea");
  await box.fill("Your Name\nJanuary 5\nRosa Delgado\nJanuary 6\nOmar Haddad\nJanuary 7\nBea Moreno"); await page.getByText("Which is right?").waitFor(); assert.equal(await page.locator("#paste-list").count(), 0); await shot(page, "picker-order");
  await page.getByRole("button", { name: "Rosa Delgado is Jan 5" }).click(); await page.getByText("3 birthdays found").waitFor(); await page.locator("#paste-list").getByText("Jan 6").waitFor();
  await page.locator("#paste-unread").getByRole("button", { name: /Your Name/ }).click(); await page.getByLabel("Month", { exact: true }).selectOption("8"); await page.getByLabel("Day", { exact: true }).selectOption("9"); await page.getByRole("button", { name: "Add to the list, ticked" }).click(); await page.getByText("4 birthdays found").waitFor(); await page.getByRole("button", { name: "Add 1 birthday" }).waitFor();
  await page.getByRole("button", { name: "Start over" }).click(); assert.equal(await box.inputValue(), "");
  await box.evaluate((el) => { const d = new DataTransfer(); d.setData("text/plain", "January"); d.setData("text/html", '<div><h2>January</h2><a aria-label="Rosa Delgado (1/5)"><img alt="Rosa Delgado"></a><a aria-label="Omar Haddad (1/19)"></a><script>window.hacked=1<\/script><img src=x onerror="window.hacked=1"></div>'); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); });
  await page.getByText("Pasted page").waitFor(); await page.getByText("2 birthdays found").waitFor(); assert.equal(await page.evaluate(() => window.hacked), undefined);
  await page.getByRole("button", { name: "Start over" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "birthdays.html", mimeType: "text/html", buffer: Buffer.from('<!doctype html><html><body><h2>January</h2><p>Rosa Delgado</p><script type="application/json">{"n":{"name":"Rosa Delgado","birthdate":{"day":5,"month":1,"year":1991}},"m":{"name":"Omar Haddad","birthdate":{"day":2,"month":2}}}</script></body></html>') });
  await page.getByText("birthdays.html").waitFor(); await page.getByText("2 birthdays found").waitFor(); await page.getByText("Jan 5, 1991").waitFor(); await ctx.close();
});

await step("picker: 1,500 people stay quick, and a failed batch carries on", async () => {
  const { page, ctx } = await open(); await page.goto(APP + "/settings/birthdays"); const t0 = Date.now();
  await page.locator("textarea").fill(Array.from({ length: 1500 }, (_, i) => `${word(i)} ${word(i * 7 + 3)} (${(i % 12) + 1}/${(i % 28) + 1})`).join("\n")); await page.getByText("1500 birthdays found").waitFor(); console.log("     read in", Date.now() - t0, "ms");
  await page.getByLabel("Which month").selectOption("1"); await page.getByRole("button", { name: "Tick all 125 shown" }).click(); const t1 = Date.now(); await page.locator("#paste-list input").first().uncheck(); console.log("     one tick in", Date.now() - t1, "ms");
  await page.locator("#paste-list input").first().check(); const before = (await db()).pingpath_contacts.length; await fetch(MOCK + "/__fail"); await page.getByRole("button", { name: "Add 125 birthdays" }).click(); await page.getByRole("alert").filter({ hasText: /./ }).first().waitFor(); assert.equal((await db()).pingpath_contacts.length, before, "nobody left behind");
  await page.getByRole("button", { name: "Add 125 birthdays" }).click(); await page.getByText("125 birthdays added").waitFor(); assert.equal((await db()).pingpath_contacts.length, before + 125);
  await page.getByRole("button", { name: "Undo" }).click(); await page.getByRole("button", { name: "Yes, undo" }).click(); await page.getByText("Taken back").waitFor(); assert.equal((await db()).pingpath_contacts.length, before); await ctx.close();
});

await step("tour steps and home still work", async () => {
  const { page, ctx } = await open(); await page.goto(APP + "/tour?track=whatsnew"); await page.waitForTimeout(5000); await shot(page, "tour-whatsnew");
  for (let i = 0; i < 2; i++) { await page.getByRole("button", { name: /next/i }).first().click().catch(() => {}); await page.waitForTimeout(3500); await shot(page, `tour-${i + 1}`); }
  await page.goto(APP + "/home"); await page.getByText("Coming up").waitFor(); await page.goto(APP + "/guide"); await page.getByText("Add birthdays from a list (like Facebook)").waitFor(); await ctx.close();
  const d = await open({ viewport: { width: 1280, height: 850 }, deviceScaleFactor: 1 }); await d.page.goto(APP + "/settings/birthdays"); await d.page.locator("textarea").fill(LIST); await d.page.getByText("7 birthdays found").waitFor(); await d.page.getByRole("checkbox", { name: /Ana Reyes/ }).check(); await shot(d.page, "picker-computer"); await d.ctx.close();
});
await browser.close(); console.log(problems.length ? "PROBLEMS\n" + [...new Set(problems)].join("\n") : "NO PROBLEMS"); fs.writeFileSync(`${OUT}/result.txt`, problems.length ? [...new Set(problems)].join("\n") : "no problems");
