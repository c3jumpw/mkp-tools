import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import { MONTH_NAMES, nextOccurrence, occasionTypeLabel, startOfDay } from "@/lib/occasions";
import type { OccasionKind } from "@/lib/types";

type Row = {
  kind: OccasionKind;
  label: string;
  month: number;
  day: number;
  year: number | null;
  source: "manual" | "calendar";
  dismissed: boolean;
  contact: {
    full_name: string;
    phone: string | null;
    email: string | null;
    pingpath_contact_tags: { tag: { name: string } | { name: string }[] | null }[] | null;
  } | null;
};

function cell(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Birthdays and special dates as a spreadsheet, January to December
 * (or one month with ?month=3), for a monthly list or to share.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const monthParam = Number(new URL(request.url).searchParams.get("month"));
  const month = Number.isInteger(monthParam) && monthParam >= 1 && monthParam <= 12 ? monthParam : null;

  const rows = await fetchAllRows<Row>((from, to) => {
    let q = supabase
      .from("pingpath_occasions")
      .select(
        "kind, label, month, day, year, source, dismissed, contact:pingpath_contacts(full_name, phone, email, pingpath_contact_tags(tag:pingpath_tags(name)))"
      )
      .eq("dismissed", false);
    if (month) q = q.eq("month", month);
    return q.order("id").range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>;
  });

  const today = startOfDay(new Date());
  const name = (r: Row) => r.contact?.full_name || r.label || "";
  rows.sort((a, b) => a.month - b.month || a.day - b.day || name(a).localeCompare(name(b)));

  const header = ["Month", "Day", "Name", "Occasion", "Year", "Turns / years", "Phone", "Email", "Tags", "In contacts", "From"];
  const lines = [header.map(cell).join(",")];
  for (const r of rows) {
    const next = nextOccurrence(r.month, r.day, today);
    const turns = r.year && r.kind !== "other" ? next.getFullYear() - r.year : null;
    const tags = (r.contact?.pingpath_contact_tags ?? [])
      .flatMap((t) => (Array.isArray(t.tag) ? t.tag : t.tag ? [t.tag] : []))
      .map((t) => t.name)
      .join("; ");
    lines.push(
      [
        MONTH_NAMES[r.month - 1],
        r.day,
        name(r),
        occasionTypeLabel(r),
        r.year,
        turns,
        r.contact?.phone,
        r.contact?.email,
        tags,
        r.contact ? "Yes" : "No",
        r.source === "calendar" ? "Google Calendar" : "Added in PingPath",
      ]
        .map(cell)
        .join(",")
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const which = month ? MONTH_NAMES[month - 1].toLowerCase() : "all";
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pingpath-birthdays-${which}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
