"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import type { Contact, PhoneEntry } from "@/lib/types";
import { SOURCE_LABEL } from "@/lib/types";
import {
  FLAG_TEXT,
  QUEUES,
  buildIndex,
  inQueue,
  lookalikes,
  reviewFlags,
  type ReviewFlag,
  type ReviewQueue,
} from "@/lib/contactReview";
import PhonesEditor from "@/components/contacts/PhonesEditor";
import ActionBar from "@/components/ActionBar";
import { markAllReviewed, markReviewed, mergeInto, notTheSamePerson } from "@/app/(app)/contacts/review/actions";
import { deleteContact } from "@/app/(app)/contacts/actions";

export type Usage = Record<string, { tags: number; blasts: number; dates: number }>;

/**
 * Contacts › Review: lists of people who need a look (new from an import,
 * missing details, possible duplicates, not in the latest file), one person
 * at a time. Changes show straight away; nothing here touches your phone.
 */
export default function ReviewClient({ contacts, usage }: { contacts: Contact[]; usage: Usage }) {
  const [patched, setPatched] = useState<Record<string, Partial<Contact>>>({});
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<ReviewQueue | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [pending, startTransition] = useTransition();

  const live = useMemo(
    () => contacts.filter((c) => !gone.has(c.id)).map((c) => (patched[c.id] ? { ...c, ...patched[c.id] } : c)),
    [contacts, gone, patched],
  );
  const index = useMemo(() => buildIndex(live), [live]);
  const flags = useMemo(() => new Map(live.map((c) => [c.id, reviewFlags(c, index)])), [live, index]);
  const byId = useMemo(() => new Map(live.map((c) => [c.id, c])), [live]);
  const lists = useMemo(() => {
    const out = {} as Record<ReviewQueue, Contact[]>;
    for (const q of QUEUES) out[q.id] = live.filter((c) => inQueue(flags.get(c.id) ?? [], q.id));
    return out;
  }, [live, flags]);

  const active: ReviewQueue = queue ?? QUEUES.find((q) => !q.quiet && lists[q.id].length)?.id ?? "new";
  const info = QUEUES.find((q) => q.id === active)!;
  const list = lists[active];
  const waiting = list.filter((c) => !skipped.has(c.id));
  const current = (picked ? list.find((c) => c.id === picked) : undefined) ?? waiting[0] ?? null;
  const upNext = waiting.filter((c) => c.id !== current?.id).slice(0, 6);

  function run(work: () => Promise<void>, after: () => void) {
    setError("");
    startTransition(async () => {
      try {
        await work();
        after();
        setPicked(null);
        setVersion((v) => v + 1);
      } catch (e) {
        setError(e instanceof Error ? e.message : "That didn't save. Try again.");
      }
    });
  }
  const patch = (changes: Record<string, Partial<Contact>>) =>
    setPatched((p) => {
      const next = { ...p };
      for (const [id, c] of Object.entries(changes)) next[id] = { ...next[id], ...c };
      return next;
    });

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24">
      <Link href="/contacts" className="text-sm text-muted hover:text-ink">
        ← All contacts
      </Link>
      <h1 className="font-display text-2xl md:text-3xl mt-3 mb-1">Review contacts</h1>
      <p className="text-sm text-muted mb-4">
        People who need a look, one at a time. Fixes save to PingPath only; your phone isn&apos;t changed.
      </p>

      <div role="tablist" className="flex md:flex-wrap gap-2 overflow-x-auto md:overflow-visible scroll-thin pb-2 mb-3 -mx-1 px-1">
        {QUEUES.map((q) => {
          const n = lists[q.id].length;
          const on = q.id === active;
          return (
            <button
              key={q.id}
              role="tab"
              aria-selected={on}
              onClick={() => {
                setQueue(q.id);
                setPicked(null);
              }}
              className={`shrink-0 whitespace-nowrap text-sm px-3 py-1.5 rounded-full border transition-colors ${
                on ? "border-accent/60 bg-accent/15" : "border-line hover:border-ink/40"
              }`}
            >
              <span className={on ? "text-accent" : "text-ink"}>{q.title}</span>{" "}
              <span className={`text-xs ${n && !q.quiet ? "text-accent" : "text-muted"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-start justify-between gap-3 mb-4">
        <p className="text-xs text-muted">{info.blurb}</p>
        {active === "new" && list.length > 1 && (
          <button
            disabled={pending}
            onClick={() => {
              if (
                !confirm(
                  `Mark all ${list.length} new contacts as seen? Anything else they're flagged for stays in the other lists.`,
                )
              )
                return;
              const ids = list.map((c) => c.id);
              const now = new Date().toISOString();
              run(
                () => markAllReviewed(ids),
                () => patch(Object.fromEntries(ids.map((id) => [id, { reviewed_at: now }]))),
              );
            }}
            className="shrink-0 text-xs text-accent hover:text-accent-hover whitespace-nowrap"
          >
            Mark all as seen
          </button>
        )}
      </div>

      {error && <p className="text-sm text-rust mb-3">{error}</p>}

      {!list.length ? (
        <div className="rounded-xl border border-line bg-surface/40 p-8 text-center">
          <p className="font-display text-xl">All clear</p>
          <p className="text-sm text-muted mt-1">Nobody in {info.title.toLowerCase()} right now.</p>
        </div>
      ) : !current ? (
        <div className="rounded-xl border border-line bg-surface/40 p-8 text-center">
          <p className="font-display text-xl">You&apos;ve been through this list</p>
          <p className="text-sm text-muted mt-1">{skipped.size} skipped for now. They&apos;ll be here next time.</p>
          <button
            onClick={() => setSkipped(new Set())}
            className="mt-4 text-sm px-4 py-2 rounded-lg border border-line"
          >
            Go through the skipped ones
          </button>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted mb-2">
            {Math.min(list.length - waiting.length + 1, list.length)} of {list.length}
          </p>
          <ReviewCard
            key={`${current.id}:${version}`}
            contact={current}
            flags={flags.get(current.id) ?? []}
            queue={active}
            others={lookalikes(current, index)}
            byId={byId}
            usage={usage}
            pending={pending}
            onSkip={() => {
              setSkipped((s) => new Set(s).add(current.id));
              setPicked(null);
            }}
            onLooksGood={(edits, ok) => {
              const now = new Date().toISOString();
              run(
                () =>
                  markReviewed(current.id, {
                    ...edits,
                    ok,
                    keep: active === "missing",
                  }),
                () =>
                  patch({
                    [current.id]: {
                      ...edits,
                      reviewed_at: now,
                      review_ok: [...new Set([...(current.review_ok ?? []), ...ok])],
                      ...(active === "missing" ? { not_in_latest_list: false } : {}),
                    },
                  }),
              );
            }}
            onDifferent={(ids) =>
              run(
                () => notTheSamePerson(ids),
                () =>
                  patch(
                    Object.fromEntries(
                      ids.map((id) => [
                        id,
                        {
                          review_ok: [...new Set([...(byId.get(id)?.review_ok ?? []), "samename", "shared"])],
                        },
                      ]),
                    ),
                  ),
              )
            }
            onMerge={(dropId) => {
              const drop = byId.get(dropId)!;
              run(
                () => mergeInto(current.id, [dropId]),
                () => {
                  const have = new Set(current.phones.map((p) => p.number));
                  patch({
                    [current.id]: {
                      phones: [...current.phones, ...drop.phones.filter((p) => !have.has(p.number))],
                    },
                  });
                  setGone((g) => new Set(g).add(dropId));
                },
              );
            }}
            onDelete={() => {
              if (
                !confirm(
                  `Delete ${current.full_name}? This removes them from any blasts and their history, and can't be undone.`,
                )
              )
                return;
              run(
                () => deleteContact(current.id),
                () => setGone((g) => new Set(g).add(current.id)),
              );
            }}
          />
          {upNext.length > 0 && (
            <div className="mt-5">
              <p className="text-xs text-muted mb-1.5">Up next</p>
              <div className="flex flex-wrap gap-1.5">
                {upNext.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setPicked(c.id)}
                    style={{ minHeight: 30 }}
                    className="text-xs px-2.5 py-1 rounded-full border border-line text-muted hover:text-ink max-w-[12rem] truncate"
                  >
                    {c.full_name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function usedText(u: Usage[string] | undefined): string {
  if (!u) return "";
  const parts = [
    u.tags && `${u.tags} tag${u.tags === 1 ? "" : "s"}`,
    u.blasts && `${u.blasts} blast${u.blasts === 1 ? "" : "s"}`,
    u.dates && `${u.dates} date${u.dates === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return parts.join(" · ");
}

const FIXABLE: ReviewFlag[] = ["name", "firstname", "labels", "number", "nonumber", "shared", "samename"];

function ReviewCard({
  contact: c,
  flags,
  queue,
  others,
  byId,
  usage,
  pending,
  onSkip,
  onLooksGood,
  onDifferent,
  onMerge,
  onDelete,
}: {
  contact: Contact;
  flags: ReviewFlag[];
  queue: ReviewQueue;
  others: { shared: string[]; sameName: string[] };
  byId: Map<string, Contact>;
  usage: Usage;
  pending: boolean;
  onSkip: () => void;
  onLooksGood: (edits: { full_name?: string; phones?: PhoneEntry[] }, ok: string[]) => void;
  onDifferent: (ids: string[]) => void;
  onMerge: (dropId: string) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(c.full_name);
  const [phones, setPhones] = useState<PhoneEntry[]>(c.phones?.length ? c.phones : []);
  const cleanPhones = phones.filter((p) => p.number.trim());
  const nameEdited = name.trim() !== c.full_name && !!name.trim();
  const phonesEdited = JSON.stringify(cleanPhones) !== JSON.stringify(c.phones ?? []);
  const edited = nameEdited || phonesEdited;
  const lookalikeIds = [...others.shared, ...others.sameName].filter((id) => byId.has(id));
  const used = usedText(usage[c.id]);

  function looksGood() {
    const edits = {
      ...(nameEdited ? { full_name: name.trim() } : {}),
      ...(phonesEdited ? { phones: cleanPhones } : {}),
    };
    // What's still flagged after the edits is fine as it is.
    const after = { ...c, ...edits };
    const stillFlagged = reviewFlags(after, buildIndex([...byId.values()].map((x) => (x.id === c.id ? after : x))));
    onLooksGood(
      edits,
      stillFlagged.filter((f) => FIXABLE.includes(f)),
    );
  }

  return (
    <>
      <div className="rounded-2xl border border-line bg-surface/40 p-4 md:p-5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Name"
          className="w-full font-display text-2xl bg-transparent focus:outline-none border-b border-transparent focus:border-accent"
        />
        <div className="flex flex-wrap items-center gap-1.5 mt-2 text-xs">
          <span className="px-2 py-0.5 rounded-full border border-line text-muted whitespace-nowrap">
            {SOURCE_LABEL[c.source] ?? "Added in PingPath"}
          </span>
          {!c.reviewed_at && <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent">New</span>}
          {used && (
            <span className="px-2 py-0.5 rounded-full border border-line text-muted whitespace-nowrap">{used}</span>
          )}
          <Link href={`/contacts/${c.id}`} className="ml-auto whitespace-nowrap">
            <span className="text-accent hover:text-accent-hover">Full page →</span>
          </Link>
        </div>

        {flags.length > 0 && (
          <ul className="mt-3 space-y-1">
            {flags.map((f) => (
              <li key={f} className="text-sm flex gap-2">
                <span className={f === "missing" ? "text-rust" : "text-accent"}>•</span>
                <span>{FLAG_TEXT[f]}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4">
          <p className="text-xs text-muted mb-1.5">Numbers</p>
          <PhonesEditor id="review-phones" phones={phones} onChange={setPhones} />
        </div>

        {lookalikeIds.length > 0 && (
          <div className="mt-5">
            <p className="text-xs text-muted mb-1.5">Looks like</p>
            <div className="space-y-2">
              {lookalikeIds.map((id) => {
                const o = byId.get(id)!;
                const u = usedText(usage[id]);
                return (
                  <div key={id} className="rounded-xl border border-line px-3 py-2.5 flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{o.full_name}</p>
                      <p className="text-xs text-muted">
                        {o.phones.map((p) => p.number + (p.label ? ` · ${p.label}` : "")).join(", ") || "No number"}
                      </p>
                      <p className="text-xs text-muted">
                        {SOURCE_LABEL[o.source]}
                        {u && ` · ${u}`}
                      </p>
                    </div>
                    <button
                      disabled={pending}
                      onClick={() => {
                        if (
                          confirm(
                            `Merge ${o.full_name} into ${c.full_name}? Their numbers, tags, blasts and dates move here and the other entry is deleted.`,
                          )
                        )
                          onMerge(id);
                      }}
                      className="shrink-0 text-xs px-2.5 py-1.5 rounded-md border border-line hover:border-ink/50"
                    >
                      Merge into this one
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {queue === "missing" && (
          <p className="mt-4 text-xs text-muted">
            Keep them if they still matter (they stay out of this list), or delete them.
          </p>
        )}
      </div>

      <ActionBar>
        <div className="flex flex-wrap gap-2">
          <button onClick={onSkip} disabled={pending} className="text-sm px-4 py-2.5 rounded-lg border border-line">
            Skip
          </button>
          {queue === "missing" && (
            <button
              onClick={onDelete}
              disabled={pending}
              className="text-sm px-4 py-2.5 rounded-lg border border-rust/50 text-rust hover:bg-rust/10"
            >
              Delete
            </button>
          )}
          {queue === "duplicates" && lookalikeIds.length > 0 && (
            <button
              onClick={() => onDifferent([c.id, ...lookalikeIds])}
              disabled={pending}
              className="text-sm px-4 py-2.5 rounded-lg border border-line"
            >
              Different people
            </button>
          )}
          <button
            onClick={looksGood}
            disabled={pending}
            className="ml-auto text-sm px-4 py-2.5 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-60"
          >
            {pending
              ? "Saving…"
              : queue === "missing"
                ? edited
                  ? "Save and keep"
                  : "Keep"
                : edited
                  ? "Save, looks good"
                  : "Looks good"}
          </button>
        </div>
      </ActionBar>
    </>
  );
}
