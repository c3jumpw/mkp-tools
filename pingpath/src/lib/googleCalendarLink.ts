/**
 * "Add to Google Calendar" links: open Google Calendar with a yearly all-day
 * event ready to save, named the way PingPath's calendar sync reads it back
 * ("Alicia Grant Bday"), so the date ends up in one place.
 */
import { addDays, nextOccurrence, startOfDay } from "@/lib/occasions";

const ymd = (d: Date) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;

/** The Google Calendar ID inside a secret iCal address (…/calendar/ical/<id>/private-…/basic.ics). Not secret by itself. */
export function calendarIdFromFeedUrl(url: string): string | null {
  const m = url.match(/\/calendar\/ical\/([^/]+)\//);
  if (!m) return null;
  try {
    const id = decodeURIComponent(m[1]);
    return id.includes("@") ? id : null;
  } catch {
    return null;
  }
}

export function eventTitle(name: string, kind: "birthday" | "anniversary"): string {
  return `${name.trim()} ${kind === "birthday" ? "Bday" : "Anniversary"}`;
}

export function googleCalendarEventLink(
  o: {
    name: string;
    kind: "birthday" | "anniversary";
    month: number;
    day: number;
    year?: number | null;
    /** Puts the event straight into this calendar (your birthdays calendar), when Google honours it. */
    calendarId?: string | null;
  },
  today: Date = new Date()
): string {
  const start = nextOccurrence(o.month, o.day, startOfDay(today));
  const end = addDays(start, 1);
  // "Born 1990" / "Married 2015" is how PingPath's calendar sync picks the year back up.
  const details = [
    o.year ? `${o.kind === "birthday" ? "Born" : "Married"} ${o.year}` : "",
    "Added from PingPath",
  ]
    .filter(Boolean)
    .join("\n");
  const recur =
    o.month === 2 && o.day === 29 ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY";
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: eventTitle(o.name, o.kind),
    dates: `${ymd(start)}/${ymd(end)}`,
    recur,
    details,
  });
  if (o.calendarId) params.set("src", o.calendarId);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
