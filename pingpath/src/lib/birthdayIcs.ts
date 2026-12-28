/** One calendar file with many birthdays, named the way the calendar sync reads them back ("Alicia Grant Bday"). */
import { addDays, nextOccurrence, startOfDay } from "@/lib/occasions";
import { eventTitle } from "@/lib/googleCalendarLink";

const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Calendar files keep lines under 75 bytes; longer ones continue after a space. */
function fold(line: string): string {
  const out: string[] = [];
  let part = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 73) {
      out.push(part);
      part = " ";
      size = 1;
    }
    part += ch;
    size += n;
  }
  return [...out, part].join("\r\n");
}

export function birthdaysToIcs(
  people: { id: string; name: string; month: number; day: number; year: number | null }[],
  now: Date = new Date()
): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PingPath//Birthdays//EN", "CALSCALE:GREGORIAN"];
  for (const p of people) {
    const start = nextOccurrence(p.month, p.day, startOfDay(now));
    lines.push(
      "BEGIN:VEVENT",
      // The same person keeps the same id, so importing twice doesn't make two events.
      `UID:${p.id}@pingpath`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(start)}`,
      `DTEND;VALUE=DATE:${ymd(addDays(start, 1))}`,
      p.month === 2 && p.day === 29 ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY",
      `SUMMARY:${esc(eventTitle(p.name, "birthday"))}`,
      `DESCRIPTION:${esc((p.year ? `Born ${p.year}\n` : "") + "Added from PingPath")}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT"
    );
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
