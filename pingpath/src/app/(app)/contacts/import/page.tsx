"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { parseCsv } from "@/lib/csv";
import {
  ROLE_LABEL,
  buildRecords,
  guessRoles,
  pairLabels,
  type ColumnRole,
  type PhoneEntry,
} from "@/lib/contactImport";
import ActionBar from "@/components/ActionBar";
import { applyImport, previewImport, type ImportPreview, type ImportResult } from "./actions";

const ROLES = Object.keys(ROLE_LABEL) as ColumnRole[];

export default function ImportPage() {
  const [raw, setRaw] = useState("");
  const [fileName, setFileName] = useState("");
  const [roles, setRoles] = useState<ColumnRole[] | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const parsed = useMemo(() => (raw.trim() ? parseCsv(raw.replace(/^﻿/, "")) : []), [raw]);
  const headers = useMemo(() => parsed[0] || [], [parsed]);
  const dataRows = useMemo(() => parsed.slice(1), [parsed]);
  const guessed = useMemo(() => guessRoles(headers), [headers]);
  const active = roles && roles.length === headers.length ? roles : guessed;
  const pairs = useMemo(() => pairLabels(headers, active), [headers, active]);
  const { records, noName } = useMemo(() => buildRecords(headers, dataRows, active), [headers, dataRows, active]);
  const hasName = active.some((r) => r === "full_name" || r === "first_name" || r === "last_name");

  function reset(text: string, name = "") {
    setRaw(text);
    setFileName(name);
    setRoles(null);
    setPreview(null);
    setResult(null);
    setError("");
  }

  function setRole(i: number, role: ColumnRole) {
    const next = [...active];
    next[i] = role;
    setRoles(next);
    setPreview(null);
  }

  function check() {
    if (!hasName) {
      setError("Choose which column has the name.");
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        setPreview(await previewImport(records));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't check the file.");
      }
    });
  }

  function run() {
    setError("");
    startTransition(async () => {
      try {
        setResult(await applyImport(records));
        setPreview(null);
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "The import stopped part-way. Running it again picks up where it stopped.",
        );
      }
    });
  }

  const sample = (i: number) => dataRows.find((r) => (r[i] ?? "").trim())?.[i] ?? "";
  const labelOf = (i: number) => {
    for (const [num, lab] of pairs) if (lab === i) return headers[num] || `Column ${num + 1}`;
    return null;
  };

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24">
      <Link href="/contacts" className="text-sm text-muted hover:text-ink">
        ← All contacts
      </Link>
      <h1 className="font-display text-2xl md:text-3xl mt-3 mb-2">Import contacts</h1>
      <p className="text-sm text-muted mb-6">
        Export your contacts as CSV from your phone, iCloud or Google Contacts, then upload or paste it. People already
        in PingPath are matched by any of their numbers and updated; anyone new is added and marked{" "}
        <span className="text-accent">New</span> so you can check them in Review.
      </p>

      {result ? (
        <Done result={result} onAgain={() => reset("")} />
      ) : preview ? (
        <PreviewPanel preview={preview} pending={pending} error={error} onBack={() => setPreview(null)} onRun={run} />
      ) : (
        <>
          <div className="mb-4 flex items-center gap-3 flex-wrap">
            <label className="inline-block text-sm px-3 py-2 rounded-lg border border-line cursor-pointer hover:border-ink/40">
              Choose CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) f.text().then((t) => reset(t, f.name));
                }}
              />
            </label>
            {fileName && <span className="text-xs text-muted truncate">{fileName}</span>}
          </div>

          <textarea
            value={raw}
            onChange={(e) => reset(e.target.value)}
            placeholder="Or paste CSV text here — first row should be headers."
            rows={5}
            className="w-full rounded-lg bg-surface border border-line px-3 py-2 text-xs font-mono mb-4 focus:outline-none focus:ring-2 focus:ring-accent/50"
          />

          {headers.length > 0 && (
            <>
              <h2 className="text-sm font-medium mb-1">
                Map columns · {dataRows.length} row{dataRows.length === 1 ? "" : "s"} found
              </h2>
              <p className="text-xs text-muted mb-3">
                Add as many phone number columns as the file has. A label column (Mobile, Home…) goes with the number
                next to it.
              </p>
              <div className="rounded-xl border border-line divide-y divide-line mb-4">
                {headers.map((h, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm truncate">{h || `Column ${i + 1}`}</p>
                      <p className="text-xs text-muted truncate">
                        {active[i] === "label" && labelOf(i) ? `Label for ${labelOf(i)} · ` : ""}
                        {sample(i) || "empty"}
                      </p>
                    </div>
                    <select
                      aria-label={`What ${h || `column ${i + 1}`} holds`}
                      value={active[i]}
                      onChange={(e) => setRole(i, e.target.value as ColumnRole)}
                      className="shrink-0 w-44 rounded-lg bg-surface border border-line px-2 py-1.5 text-sm"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-line overflow-x-auto scroll-thin mb-2">
                <table className="text-xs w-full">
                  <thead className="bg-surface-2 text-muted">
                    <tr>
                      <th className="text-left px-3 py-2 whitespace-nowrap">Name</th>
                      <th className="text-left px-3 py-2 whitespace-nowrap">Numbers</th>
                      <th className="text-left px-3 py-2 whitespace-nowrap">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {records.slice(0, 5).map((r, i) => (
                      <tr key={i} className="align-top">
                        <td className="px-3 py-2 whitespace-nowrap">{r.full_name}</td>
                        <td className="px-3 py-2">
                          <Numbers phones={r.phones} />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{r.email || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted mb-4">
                {records.length} {records.length === 1 ? "person" : "people"}
                {noName > 0 && ` · ${noName} row${noName === 1 ? "" : "s"} without a name will be left out`}
              </p>

              <ActionBar>
                {error && <p className="text-sm text-rust mb-2">{error}</p>}
                <div className="flex items-center gap-3">
                  <button
                    onClick={check}
                    disabled={pending || !records.length}
                    className="shrink-0 text-sm px-4 py-2.5 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-60"
                  >
                    {pending ? "Checking…" : `Check ${records.length} contacts`}
                  </button>
                  <p className="text-xs text-muted">Nothing changes until you&apos;ve seen what the import will do.</p>
                </div>
              </ActionBar>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Numbers({ phones }: { phones: PhoneEntry[] }) {
  if (!phones.length) return <span className="text-muted">—</span>;
  return (
    <span className="flex flex-col gap-0.5">
      {phones.map((p, i) => (
        <span key={i} className="[overflow-wrap:anywhere]">
          {p.number}
          {p.label && <span className="text-muted"> · {p.label}</span>}
        </span>
      ))}
    </span>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone?: "accent" | "moss" | "rust" }) {
  const color = tone === "accent" ? "text-accent" : tone === "moss" ? "text-moss" : tone === "rust" ? "text-rust" : "";
  return (
    <div className="rounded-xl border border-line bg-surface/40 px-3 py-2.5">
      <p className={`font-display text-2xl ${color}`}>{n}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  if (!count) return null;
  return (
    <details className="rounded-xl border border-line mb-2 group">
      <summary className="cursor-pointer px-4 py-3 text-sm flex items-center justify-between gap-3">
        <span>{title}</span>
        <span className="text-xs text-muted whitespace-nowrap">
          {count} <span className="group-open:hidden">▾</span>
          <span className="hidden group-open:inline">▴</span>
        </span>
      </summary>
      <div className="border-t border-line px-4 py-3 max-h-80 overflow-y-auto scroll-thin text-sm">{children}</div>
    </details>
  );
}

const SOURCE: Record<string, string> = { manual: "Added in PingPath", import: "Imported", icloud: "From iPhone" };

function PreviewPanel({
  preview: p,
  pending,
  error,
  onBack,
  onRun,
}: {
  preview: ImportPreview;
  pending: boolean;
  error: string;
  onBack: () => void;
  onRun: () => void;
}) {
  const c = p.counts;
  const more = (shown: number, total: number) =>
    total > shown ? <p className="text-xs text-muted mt-2">…and {total - shown} more</p> : null;
  const nothing = !c.updates && !c.creates && !c.merges && !p.missing.length;

  return (
    <div>
      <h2 className="text-sm font-medium mb-3">What this import will do · {p.rows} people in the file</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
        <Stat n={c.updates} label="updated" tone="moss" />
        <Stat n={c.creates} label="new" tone="accent" />
        <Stat n={c.merges} label="merged" />
        <Stat n={c.missing} label="not in this file" tone={c.missing ? "rust" : undefined} />
      </div>
      <p className="text-xs text-muted mb-4">
        {c.unchanged} already up to date
        {c.repeats > 0 && ` · ${c.repeats} repeated row${c.repeats === 1 ? "" : "s"} skipped`}. Tags, blasts, dates and
        notes always stay.
      </p>

      <div className="rounded-xl border border-line bg-surface/40 px-4 py-3 mb-4 text-sm flex items-center justify-between gap-3">
        <span className="text-muted">Want a copy of your contacts as they are now?</span>
        <a href="/contacts/export" download className="shrink-0">
          <span className="text-accent hover:text-accent-hover">Download backup</span>
        </a>
      </div>

      <Section title="Name changes" count={c.names}>
        <ul className="space-y-1">
          {p.names.map((n, i) => (
            <li key={i}>
              <span className="text-muted line-through">{n.before}</span> → {n.after}
            </li>
          ))}
        </ul>
        {more(p.names.length, c.names)}
      </Section>
      <Section title="Numbers added or removed" count={c.numbers}>
        <ul className="space-y-3">
          {p.numbers.map((n, i) => (
            <li key={i}>
              <p className="font-medium">{n.name}</p>
              <div className="grid grid-cols-2 gap-3 text-xs mt-1">
                <div>
                  <p className="text-muted mb-0.5">Now</p>
                  <Numbers phones={n.before} />
                </div>
                <div>
                  <p className="text-muted mb-0.5">After import</p>
                  <Numbers phones={n.after} />
                </div>
              </div>
            </li>
          ))}
        </ul>
        {more(p.numbers.length, c.numbers)}
      </Section>
      {c.labels > 0 && (
        <p className="text-xs text-muted mb-2 px-1">
          {c.labels} contact{c.labels === 1 ? "" : "s"} only get labels (Mobile, Home…) on numbers they already have.
        </p>
      )}
      <Section title="New contacts (marked New for review)" count={c.creates}>
        <ul className="space-y-2">
          {p.creates.map((n, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>
                {n.name}
                {n.sharesWith.length > 0 && (
                  <span className="block text-xs text-rust">Shares a number with {n.sharesWith.join(", ")}</span>
                )}
              </span>
              <span className="text-xs text-right">
                <Numbers phones={n.phones} />
              </span>
            </li>
          ))}
        </ul>
        {more(p.creates.length, c.creates)}
      </Section>
      <Section title="Merged (same person, several entries)" count={c.merges}>
        <ul className="space-y-1">
          {p.merges.map((m, i) => (
            <li key={i}>
              {m.names.join(" + ")} → <strong className="font-medium">{m.into}</strong>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted mt-2">Tags, blasts, dates and activity move to the one that&apos;s kept.</p>
      </Section>
      <Section title="In PingPath but not in this file" count={c.missing}>
        <p className="text-xs text-muted mb-2">
          Nothing is deleted. They&apos;re flagged &quot;Not in latest list&quot; so you can keep or delete each one in
          Review.
        </p>
        <ul className="space-y-2">
          {p.missing.map((m) => (
            <li key={m.id} className="flex justify-between gap-3">
              <span>
                {m.name}
                <span className="block text-xs text-muted">
                  {SOURCE[m.source] ?? m.source}
                  {m.used > 0 && " · has tags, blasts or dates"}
                </span>
              </span>
              <span className="text-xs text-right">
                <Numbers phones={m.phones} />
              </span>
            </li>
          ))}
        </ul>
      </Section>



      <ActionBar>
        {error && <p className="text-sm text-rust mb-2">{error}</p>}
        <div className="flex gap-2">
          <button onClick={onBack} disabled={pending} className="text-sm px-4 py-2.5 rounded-lg border border-line">
            Back
          </button>
          <button
            onClick={onRun}
            disabled={pending || nothing}
            className="text-sm px-4 py-2.5 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-60"
          >
            {pending ? "Importing…" : nothing ? "Nothing to change" : "Import now"}
          </button>
        </div>
      </ActionBar>
    </div>
  );
}

function Done({ result: r, onAgain }: { result: ImportResult; onAgain: () => void }) {
  return (
    <div className="rounded-xl border border-moss/40 bg-moss/10 p-5">
      <p className="text-sm">
        Updated <strong>{r.updated}</strong>, added <strong>{r.created}</strong> new
        {r.merged > 0 && (
          <>
            , merged <strong>{r.merged}</strong> duplicate{r.merged === 1 ? "" : "s"}
          </>
        )}
        {r.flagged > 0 && (
          <>
            , flagged <strong>{r.flagged}</strong> not in this file
          </>
        )}
        .
      </p>
      <div className="flex gap-2 mt-4 flex-wrap">
        <Link href="/contacts/review" className="text-sm px-4 py-2 rounded-lg bg-accent font-medium">
          <span className="text-bg">Open Review</span>
        </Link>
        <Link href="/contacts" className="text-sm px-4 py-2 rounded-lg border border-line">
          View contacts
        </Link>
        <button onClick={onAgain} className="text-sm px-4 py-2 rounded-lg border border-line">
          Import another file
        </button>
      </div>
    </div>
  );
}
