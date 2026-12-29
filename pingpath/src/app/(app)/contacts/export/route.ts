import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import { facebookProfileUrl } from "@/lib/facebook";
import type { PhoneEntry } from "@/lib/contactImport";

type Row = {
  full_name: string;
  nickname: string | null;
  phones: PhoneEntry[] | null;
  email: string | null;
  instagram_handle: string | null;
  tiktok_handle: string | null;
  facebook_handle: string | null;
  notes: string | null;
  status: string;
  source: string;
  created_at: string;
  pingpath_contact_tags: { tag: { name: string } | { name: string }[] | null }[] | null;
};

const SOURCE: Record<string, string> = { manual: "Added in PingPath", import: "Imported", icloud: "From iPhone" };

function cell(v: string | null | undefined): string {
  const s = v ?? "";
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** All of your contacts as a CSV, in the same shape the import reads back. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const rows = await fetchAllRows<Row>((from, to) =>
    supabase
      .from("pingpath_contacts")
      .select(
        "full_name, nickname, phones, email, instagram_handle, tiktok_handle, facebook_handle, notes, status, source, created_at, pingpath_contact_tags(tag:pingpath_tags(name))",
      )
      .order("full_name")
      .order("id")
      .range(from, to),
  );

  const most = Math.max(1, ...rows.map((r) => r.phones?.length ?? 0));
  const phoneHeaders = Array.from({ length: most }, (_, i) =>
    i === 0 ? ["Main phone label", "Main phone"] : [`Phone ${i + 1} label`, `Phone ${i + 1}`],
  ).flat();
  const header = [
    "Name",
    "Nickname",
    ...phoneHeaders,
    "Email",
    "Instagram",
    "TikTok",
    "Facebook",
    "Notes",
    "Tags",
    "Status",
    "Added by",
    "Added on",
  ];
  const lines = [header.map(cell).join(",")];
  for (const r of rows) {
    const phones = Array.from({ length: most }, (_, i) => {
      const p = r.phones?.[i];
      return p ? [p.label || "No label", p.number] : ["", ""];
    }).flat();
    const tags = (r.pingpath_contact_tags ?? [])
      .flatMap((t) => (Array.isArray(t.tag) ? t.tag : t.tag ? [t.tag] : []))
      .map((t) => t.name)
      .join("; ");
    lines.push(
      [
        r.full_name,
        r.nickname,
        ...phones,
        r.email,
        r.instagram_handle,
        r.tiktok_handle,
        r.facebook_handle ? facebookProfileUrl(r.facebook_handle) : null,
        r.notes,
        tags,
        r.status,
        SOURCE[r.source] ?? r.source,
        r.created_at.slice(0, 10),
      ]
        .map(cell)
        .join(","),
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pingpath-contacts-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
