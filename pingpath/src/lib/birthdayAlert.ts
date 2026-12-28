/**
 * What a birthday alert says. Shared by Settings › Birthday alerts (which shows
 * the next one) and by the sender (supabase/functions/pingpath-push), so it
 * imports nothing: the sender is deployed with a copy of this file.
 *
 * One alert a day at most. On Sunday it covers the week, Sunday to Saturday;
 * on other days it names whoever has a birthday that day. No birthdays, no alert.
 */
export type AlertOccasion = {
  kind: string;
  source: string;
  contact_id: string | null;
  label: string;
  month: number;
  day: number;
  year: number | null;
  dismissed: boolean;
  last_wished_year: number | null;
  contact?: { full_name: string; status: string } | null;
};
export type Day = { y: number; m: number; d: number };
export type BirthdayAlert = { kind: "week" | "day"; title: string; body: string; names: number };

/** When alerts go out. pingpath_push_tick() in the database uses the same hour and zone. */
export const ALERT_HOUR = 9;
export const ALERT_ZONE = "America/New_York";

/** Push services refuse messages over 4 KB; this leaves room for the rest. */
const MAX_BYTES = 2800;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const utc = (x: Day) => new Date(Date.UTC(x.y, x.m - 1, x.d));
const plus = (x: Day, n: number): Day => {
  const t = new Date(Date.UTC(x.y, x.m - 1, x.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The date and hour right now where the alerts are sent from. */
export function alertClock(now: Date = new Date()): { day: Day; hour: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: ALERT_ZONE, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric" })
      .formatToParts(now)
      .map((x) => [x.type, Number(x.value)])
  );
  return { day: { y: p.year, m: p.month, d: p.day }, hour: p.hour };
}

/** Who to mention on one day. Leaves out ignored dates, people already wished and people marked Do not contact. */
function birthdaysOn(occasions: AlertOccasion[], on: Day): { name: string; turns: number | null }[] {
  const fromCalendar = new Set(occasions.filter((o) => o.kind === "birthday" && o.source === "calendar" && o.contact_id).map((o) => o.contact_id));
  const seen = new Set<string>();
  const out: { name: string; turns: number | null }[] = [];
  for (const o of occasions) {
    // Feb 29 birthdays fall on Feb 28 in other years, as on Home.
    const day = o.month === 2 && o.day === 29 && !leap(on.y) ? 28 : o.day;
    if (o.kind !== "birthday" || o.dismissed || o.month !== on.m || day !== on.d) continue;
    if (o.last_wished_year === on.y || o.contact?.status === "do_not_contact") continue;
    // Same rule as Home: the calendar's date stands in for a typed one, and a typed one needs its person.
    if (o.source === "manual" && (!o.contact_id || fromCalendar.has(o.contact_id))) continue;
    const name = (o.contact?.full_name || o.label || "").trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const turns = o.year ? on.y - o.year : null;
    out.push({ name, turns: turns && turns > 0 && turns <= 120 ? turns : null });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

const bytes = (s: string) => new TextEncoder().encode(s).length;
const label = (p: { name: string; turns: number | null }) => (p.turns ? `${p.name} (${p.turns})` : p.name);

export function birthdayAlert(occasions: AlertOccasion[], today: Day): BirthdayAlert | null {
  const sunday = utc(today).getUTCDay() === 0;
  const days = Array.from({ length: sunday ? 7 : 1 }, (_, i) => plus(today, i))
    .map((on) => ({ on, people: birthdaysOn(occasions, on) }))
    .filter((x) => x.people.length);
  const names = days.reduce((n, x) => n + x.people.length, 0);
  if (!names) return null;

  if (!sunday && names === 1) {
    const p = days[0].people[0];
    return { kind: "day", title: `Today is ${p.name}'s birthday`, body: p.turns ? `Turning ${p.turns}. Tap to open PingPath.` : "Tap to open PingPath.", names };
  }

  let body = "";
  let left = names;
  outer: for (const { on, people } of days) {
    const when = !sunday ? "" : on.d === today.d && on.m === today.m ? "Today: " : `${WEEKDAYS[utc(on).getUTCDay()]}, ${MONTHS[on.m - 1]} ${on.d}: `;
    let first = true;
    for (const p of people) {
      const piece = (first ? (body ? "\n" : "") + when : ", ") + label(p);
      if (bytes(body + piece) > MAX_BYTES) break outer;
      body += piece;
      first = false;
      left--;
    }
  }
  if (left) body += `\nand ${left} more in PingPath`;
  const count = `${names} birthday${names === 1 ? "" : "s"}`;
  return { kind: sunday ? "week" : "day", title: sunday ? `${count} this week` : `${count} today`, body, names };
}

/** The next alert that will go out, looking up to a year ahead. */
export function nextBirthdayAlert(occasions: AlertOccasion[], now: Date = new Date()): (BirthdayAlert & { day: Day }) | null {
  const { day, hour } = alertClock(now);
  for (let i = hour >= ALERT_HOUR ? 1 : 0; i <= 366; i++) {
    const on = plus(day, i);
    const alert = birthdayAlert(occasions, on);
    if (alert) return { ...alert, day: on };
  }
  return null;
}
