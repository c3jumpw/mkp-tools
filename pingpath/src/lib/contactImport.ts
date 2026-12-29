/**
 * Contact import: turning a CSV into people with several labelled numbers, and
 * working out what an import would do to the contacts already in PingPath.
 *
 * Pure functions only (no database), so the import screen, the server action
 * and tests all use the same rules.
 */

import { cleanFacebook } from "@/lib/facebook";

export type PhoneEntry = { label: string; number: string };

/** One person read from the file. */
export type ImportRecord = {
  full_name: string;
  phones: PhoneEntry[];
  nickname?: string;
  email?: string;
  instagram_handle?: string;
  tiktok_handle?: string;
  facebook_handle?: string;
  notes?: string;
};

/* ---------------------------------------------------------------- numbers */

/** Digits only, with a leading US country code dropped: "+1 (404) 555-0100" → "4045550100". */
export function normPhone(p: string | null | undefined): string {
  const digits = (p ?? "").replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
}

/** The key used to recognise the same number in two places; short codes (411, *#06#) never match. */
export function phoneKey(p: string | null | undefined): string | null {
  const n = normPhone(p);
  return n.length >= 7 ? n : null;
}

/** "No label", iPhone's "_$!<Mobile>!$_" and blanks become a plain label ("" for none). */
export function cleanLabel(label: string | null | undefined): string {
  let l = (label ?? "").trim();
  const wrapped = l.match(/^_\$!<(.*)>!\$_$/);
  if (wrapped) l = wrapped[1];
  if (/^(no label|none|-)$/i.test(l)) return "";
  return l;
}

/** A number that isn't a usual 10-digit US number or a +country number. */
export function looksOdd(p: string): boolean {
  const raw = p.trim();
  if (/[#*]/.test(raw)) return true;
  const digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) return digits.length < 8 || digits.length > 15;
  const n = normPhone(raw);
  return n.length !== 10;
}

/* ---------------------------------------------------------------- columns */

export type ColumnRole =
  | "skip"
  | "full_name"
  | "first_name"
  | "last_name"
  | "nickname"
  | "number"
  | "label"
  | "email"
  | "instagram_handle"
  | "tiktok_handle"
  | "facebook_handle"
  | "notes";

export const ROLE_LABEL: Record<ColumnRole, string> = {
  skip: "Don't import",
  full_name: "Full name",
  first_name: "First name",
  last_name: "Last name",
  nickname: "Nickname",
  number: "Phone number",
  label: "Phone label (Mobile, Home…)",
  email: "Email",
  instagram_handle: "Instagram",
  tiktok_handle: "TikTok",
  facebook_handle: "Facebook",
  notes: "Notes",
};

/** Roles a file can only have one column for. */
const SINGLE: ColumnRole[] = [
  "full_name",
  "first_name",
  "last_name",
  "nickname",
  "email",
  "instagram_handle",
  "tiktok_handle",
  "facebook_handle",
  "notes",
];

/** "Phone 2 label", "Phone 1 - Type" and "Phone 1 - Value" all reduce to their phone: "phone 2", "phone 1". */
function pairKey(header: string): string {
  return header
    .toLowerCase()
    .replace(/\b(label|type|value)\b/g, "")
    .replace(/[-_:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** PingPath's best guess at what each column holds. */
export function guessRoles(headers: string[]): ColumnRole[] {
  const roles: ColumnRole[] = headers.map((raw) => {
    const h = raw.toLowerCase().trim();
    const isPhone = /(phone|mobile|cell|tel\b|telephone|iphone)/.test(h);
    if (isPhone && /\b(label|type)\b/.test(h)) return "label";
    if (isPhone) return "number";
    if (/nick ?name/.test(h)) return "nickname";
    if (/(first|given) ?name/.test(h)) return "first_name";
    if (/(last|family|sur) ?name/.test(h)) return "last_name";
    if (/(middle|file|phonetic|company|org)/.test(h)) return "skip";
    if (/name/.test(h)) return "full_name";
    if (/e-?mail/.test(h) && !/\b(label|type)\b/.test(h)) return "email";
    if (/(instagram|insta\b|\big\b)/.test(h)) return "instagram_handle";
    if (/tik ?tok/.test(h)) return "tiktok_handle";
    if (/face ?book/.test(h)) return "facebook_handle";
    if (/note/.test(h)) return "notes";
    return "skip";
  });
  // Only the first column of a one-per-person role keeps it.
  const seen = new Set<ColumnRole>();
  roles.forEach((r, i) => {
    if (!SINGLE.includes(r)) return;
    if (seen.has(r)) roles[i] = "skip";
    seen.add(r);
  });
  // A full name column wins over first/last.
  if (roles.includes("full_name")) {
    roles.forEach((r, i) => {
      if (r === "first_name" || r === "last_name") roles[i] = "skip";
    });
  }
  return roles;
}

/** Which number column each label column describes: same name ("Phone 2 label" → "Phone 2"), else the next number column. */
export function pairLabels(headers: string[], roles: ColumnRole[]): Map<number, number> {
  const numberCols = roles.flatMap((r, i) => (r === "number" ? [i] : []));
  const labelFor = new Map<number, number>();
  roles.forEach((r, i) => {
    if (r !== "label") return;
    const key = pairKey(headers[i] ?? "");
    let target = numberCols.find((n) => !labelFor.has(n) && pairKey(headers[n] ?? "") === key);
    if (target === undefined) target = numberCols.find((n) => n > i && !labelFor.has(n));
    if (target === undefined) target = [...numberCols].reverse().find((n) => n < i && !labelFor.has(n));
    if (target !== undefined) labelFor.set(target, i);
  });
  return labelFor;
}

/** Reads the file's rows into people. Rows without a name are left out (and counted). */
export function buildRecords(
  headers: string[],
  rows: string[][],
  roles: ColumnRole[],
): { records: ImportRecord[]; noName: number } {
  const labelFor = pairLabels(headers, roles);
  const col = (role: ColumnRole) => roles.indexOf(role);
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const records: ImportRecord[] = [];
  let noName = 0;

  for (const r of rows) {
    let name = get(r, col("full_name"));
    if (!name) name = [get(r, col("first_name")), get(r, col("last_name"))].filter(Boolean).join(" ");
    const phones: PhoneEntry[] = [];
    const keys = new Set<string>();
    roles.forEach((role, i) => {
      if (role !== "number") return;
      const number = get(r, i);
      if (!number || !/\d/.test(number)) return;
      const key = phoneKey(number) ?? `raw:${number}`;
      if (keys.has(key)) return;
      keys.add(key);
      const li = labelFor.get(i);
      phones.push({ label: cleanLabel(li !== undefined ? get(r, li) : ""), number });
    });
    if (!name) {
      if (phones.length || r.some((c) => c.trim())) noName++;
      continue;
    }
    const rec: ImportRecord = { full_name: name, phones };
    for (const f of ["nickname", "email", "instagram_handle", "tiktok_handle", "facebook_handle", "notes"] as const) {
      const v = f === "facebook_handle" ? cleanFacebook(get(r, col(f))) : get(r, col(f));
      if (v) rec[f] = v;
    }
    records.push(rec);
  }
  return { records, noName };
}

/* ---------------------------------------------------------------- planning */

export type ExistingContact = {
  id: string;
  full_name: string;
  phones: PhoneEntry[];
  created_at: string;
  not_in_latest_list?: boolean;
  nickname?: string | null;
  email?: string | null;
  instagram_handle?: string | null;
  tiktok_handle?: string | null;
  facebook_handle?: string | null;
  notes?: string | null;
};

export type ContactChange = {
  full_name: string;
  phones: PhoneEntry[];
  nickname?: string;
  email?: string;
  instagram_handle?: string;
  tiktok_handle?: string;
  facebook_handle?: string;
  notes?: string;
};

export type PlannedUpdate = {
  row: number;
  id: string;
  before: { full_name: string; phones: PhoneEntry[] };
  after: ContactChange;
  nameChanged: boolean;
  /** The numbers themselves changed (added, removed or reordered), not just their labels. */
  numbersChanged: boolean;
  labelsChanged: boolean;
  /** Blanks (email, nickname…) the file fills in. */
  filled: string[];
};

export type PlannedMerge = {
  row: number;
  keepId: string;
  dropIds: string[];
  names: string[];
};

export type PlannedCreate = {
  row: number;
  record: ImportRecord;
  /** Existing people this new contact shares a number with (another row of the file already matched them). */
  sharesWith: string[];
};

export type ImportPlan = {
  updates: PlannedUpdate[];
  unchanged: number;
  creates: PlannedCreate[];
  merges: PlannedMerge[];
  /** Rows that repeat an earlier row of the file exactly. */
  repeats: number[];
  /** PingPath contacts the file doesn't have. */
  missing: string[];
  /** Contacts whose "not in latest list" flag turns on or off. */
  flagOn: string[];
  flagOff: string[];
};

const nameKey = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();

/** Full numbers match on their own; short codes (411, *3282#) only together with the same name. */
function matchKey(number: string, name: string): string | null {
  const k = phoneKey(number);
  if (k) return k;
  const n = normPhone(number);
  return n ? `short:${n}|${nameKey(name)}` : null;
}
const samePhones = (a: PhoneEntry[], b: PhoneEntry[]) =>
  a.length === b.length && a.every((p, i) => p.number === b[i].number && p.label === b[i].label);

/**
 * What importing `records` would do. Each row is matched to PingPath contacts
 * by any of its numbers (or, with no numbers, by an exact unique name):
 * no match → new contact; one → update its name and numbers; several → merge
 * them into one. The file's numbers become the contact's numbers, in the
 * file's order; everything else (tags, blasts, dates, notes) stays.
 *
 * `history` scores how much each contact is used (tags, blasts, dates,
 * activity); in a merge the most-used one is kept, then the oldest.
 */
export function planImport(
  records: ImportRecord[],
  existing: ExistingContact[],
  history: Map<string, number> = new Map(),
): ImportPlan {
  const byId = new Map(existing.map((c) => [c.id, c]));
  const byKey = new Map<string, Set<string>>();
  const byName = new Map<string, string[]>();
  for (const c of existing) {
    for (const p of c.phones ?? []) {
      const k = matchKey(p.number, c.full_name);
      if (!k) continue;
      if (!byKey.has(k)) byKey.set(k, new Set());
      byKey.get(k)!.add(c.id);
    }
    const nk = nameKey(c.full_name);
    byName.set(nk, [...(byName.get(nk) ?? []), c.id]);
  }

  const rowKeys = records.map(
    (r) => new Set(r.phones.map((p) => matchKey(p.number, r.full_name)).filter((k): k is string => !!k)),
  );

  // Candidates for each row.
  const candidates: Set<string>[] = records.map((r, i) => {
    const ids = new Set<string>();
    for (const k of rowKeys[i]) for (const id of byKey.get(k) ?? []) ids.add(id);
    if (!ids.size && !r.phones.length) {
      const same = byName.get(nameKey(r.full_name)) ?? [];
      if (same.length === 1) ids.add(same[0]);
    }
    return ids;
  });

  // A contact can belong to one row only. The row with the same name wins,
  // then the one sharing the most numbers, then the first.
  const claimedBy = new Map<string, number[]>();
  candidates.forEach((ids, i) => ids.forEach((id) => claimedBy.set(id, [...(claimedBy.get(id) ?? []), i])));
  const sharesWith: string[][] = records.map(() => []);
  const repeats = new Set<number>();
  for (const [id, rows] of claimedBy) {
    if (rows.length < 2) continue;
    const c = byId.get(id)!;
    const ck = new Set((c.phones ?? []).map((p) => matchKey(p.number, c.full_name)).filter(Boolean) as string[]);
    const score = (i: number) =>
      (nameKey(records[i].full_name) === nameKey(c.full_name) ? 1000 : 0) +
      [...rowKeys[i]].filter((k) => ck.has(k)).length * 10 -
      i / 100000;
    const winner = rows.reduce((a, b) => (score(b) > score(a) ? b : a));
    for (const i of rows) {
      if (i === winner) continue;
      candidates[i].delete(id);
      // Same name, and the winning row already has all of this row's numbers.
      const sameRow =
        nameKey(records[i].full_name) === nameKey(records[winner].full_name) &&
        [...rowKeys[i]].every((k) => rowKeys[winner].has(k));
      if (sameRow) repeats.add(i);
      else sharesWith[i].push(c.full_name);
    }
  }

  const plan: ImportPlan = {
    updates: [],
    unchanged: 0,
    creates: [],
    merges: [],
    repeats: [],
    missing: [],
    flagOn: [],
    flagOff: [],
  };
  const matched = new Set<string>();

  records.forEach((rec, row) => {
    const ids = [...candidates[row]];
    if (!ids.length) {
      if (repeats.has(row)) plan.repeats.push(row);
      else plan.creates.push({ row, record: rec, sharesWith: sharesWith[row] });
      return;
    }
    let keepId = ids[0];
    if (ids.length > 1) {
      const sorted = [...ids].sort((a, b) => {
        const h = (history.get(b) ?? 0) - (history.get(a) ?? 0);
        if (h) return h;
        return byId.get(a)!.created_at.localeCompare(byId.get(b)!.created_at);
      });
      keepId = sorted[0];
      plan.merges.push({
        row,
        keepId,
        dropIds: sorted.slice(1),
        names: sorted.map((id) => byId.get(id)!.full_name),
      });
    }
    ids.forEach((id) => matched.add(id));

    // Everyone in the group, kept contact first: their numbers and details.
    const group = [keepId, ...ids.filter((id) => id !== keepId)].map((id) => byId.get(id)!);
    const known = new Map<string, PhoneEntry>();
    for (const c of group)
      for (const p of c.phones ?? []) {
        const k = matchKey(p.number, c.full_name);
        if (k && !known.has(k)) known.set(k, p);
      }
    const phones = rec.phones.map((p) => {
      const k = matchKey(p.number, rec.full_name);
      const old = k ? known.get(k) : undefined;
      return { label: p.label || old?.label || "", number: old ? old.number : p.number };
    });

    const keep = group[0];
    const after: ContactChange = { full_name: rec.full_name, phones };
    const filled: string[] = [];
    for (const f of ["nickname", "email", "instagram_handle", "tiktok_handle", "facebook_handle", "notes"] as const) {
      const fromGroup = group.map((c) => (c[f] ?? "").trim()).find(Boolean);
      if (!(keep[f] ?? "").trim() && !fromGroup && rec[f]) {
        after[f] = rec[f];
        filled.push(f);
      }
    }
    const nameChanged = keep.full_name !== rec.full_name;
    const before = keep.phones ?? [];
    const numbersChanged = before.length !== phones.length || before.some((p, i) => p.number !== phones[i].number);
    const labelsChanged = !numbersChanged && !samePhones(before, phones);
    if (ids.length > 1 || nameChanged || numbersChanged || labelsChanged || filled.length) {
      plan.updates.push({
        row,
        id: keepId,
        before: { full_name: keep.full_name, phones: keep.phones ?? [] },
        after,
        nameChanged,
        numbersChanged,
        labelsChanged,
        filled,
      });
    } else {
      plan.unchanged++;
    }
    if (keep.not_in_latest_list) plan.flagOff.push(keepId);
  });

  for (const c of existing) {
    if (matched.has(c.id)) continue;
    plan.missing.push(c.id);
    if (!c.not_in_latest_list) plan.flagOn.push(c.id);
  }
  return plan;
}
