"use client";

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ActionBar from "@/components/ActionBar";
import OccasionDateInput, { isCompleteDate } from "@/components/OccasionDateInput";
import {
  looksLikeHtml,
  mergeResults,
  readBirthdayPage,
  readBirthdayText,
  type LineOrder,
  type PasteRow,
  type UnreadLine,
} from "@/lib/birthdayPaste";
import { buildMatcher, type HeldBirthday, type Match, type MatchContact } from "@/lib/birthdayMatch";
import { birthdaysToIcs } from "@/lib/birthdayIcs";
import { googleCalendarEventLink } from "@/lib/googleCalendarLink";
import { MONTH_NAMES, formatMonthDay, normalizeName, type SimpleDate } from "@/lib/occasions";
import { addPickedBirthdays, undoPickedBirthdays, type Added, type AddResult } from "@/app/(app)/settings/birthdays/actions";

type Row = PasteRow & { key: string; match: Match };
/** A contact's id, "new", or undefined while the question is open. */
type Who = string | undefined;
type Page = { id: number; name: string; content: string };

const PAGE = 150;
const BATCH = 100;
const MAX_FILE = 60 * 1024 * 1024;
const keyOf = (r: PasteRow) => `${normalizeName(r.name) || r.name}|${r.month}|${r.day}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const field =
  "rounded-lg bg-surface-2 border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50 min-w-0";

/**
 * Settings › Add birthdays from a list. The list is read here in the browser;
 * only the people who get ticked are ever sent to be saved.
 */
export default function BirthdayPickerClient({
  contacts,
  held,
  googleCalendarId = null,
}: {
  contacts: MatchContact[];
  held: HeldBirthday[];
  googleCalendarId?: string | null;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pages, setPages] = useState<Page[]>([]);
  const [fixed, setFixed] = useState<PasteRow[]>([]);
  const [fixedLines, setFixedLines] = useState<ReadonlySet<string>>(new Set());
  const [order, setOrder] = useState<LineOrder | undefined>(undefined);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [who, setWho] = useState<ReadonlyMap<string, string>>(new Map());
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(0);
  const [hideHere, setHideHere] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<AddResult | null>(null);
  const nextId = useRef(1);
  /** Survives a batch that fails part-way, so the finished list and Undo still cover everything added. */
  const soFar = useRef<AddResult>({ added: [], skipped: [] });

  const slowText = useDeferredValue(text);
  const parsed = useMemo(() => {
    const opts = { today: new Date(), order };
    return mergeResults([
      ...pages.map((p) => readBirthdayPage(p.content, opts)),
      ...(slowText.trim() ? [looksLikeHtml(slowText) ? readBirthdayPage(slowText, opts) : readBirthdayText(slowText, opts)] : []),
    ]);
  }, [pages, slowText, order]);
  const matcher = useMemo(() => buildMatcher(contacts, held), [contacts, held]);

  // Both readings have to exist for there to be a question.
  const undecided =
    !!parsed.order && !parsed.order.sure && !!parsed.order.samples["name-first"] && !!parsed.order.samples["date-first"];
  const rows = useMemo<Row[]>(() => {
    const all = new Map<string, Row>();
    for (const r of [...parsed.rows, ...fixed]) all.set(keyOf(r), { ...r, key: keyOf(r), match: matcher(r) });
    return [...all.values()].sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name));
  }, [parsed, fixed, matcher]);
  const unread = parsed.unread.filter((u) => !fixedLines.has(u.text));

  const picked = rows.filter((r) => ticked.has(r.key) && !saved.has(r.key) && !r.match.repeat);
  const open = picked.filter((r) => r.match.people.length > 0 && !who.get(r.key));
  const easy = open.filter((r) => onlyExact(r));
  const hereCount = rows.filter((r) => r.match.repeat).length;

  const q = normalizeName(query);
  const shown = rows.filter(
    (r) => (!month || r.month === month) && (!q || normalizeName(r.name).includes(q)) && !(hideHere && r.match.repeat)
  );
  const tickable = shown.filter((r) => !r.match.repeat && !saved.has(r.key));
  const hasInput = !!text.trim() || pages.length > 0 || fixed.length > 0;

  // Ticks live only on this screen, so warn before they're lost.
  const atRisk = picked.length > 0 && !result;
  useEffect(() => {
    if (!atRisk) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);

  const toggle = useCallback((key: string) => {
    setTicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);
  const choose = useCallback((key: string, id: string) => setWho((prev) => new Map(prev).set(key, id)), []);

  function tickShown(on: boolean) {
    setTicked((prev) => {
      const next = new Set(prev);
      for (const r of tickable) if (on) next.add(r.key); else next.delete(r.key);
      return next;
    });
  }

  function addPage(name: string, content: string) {
    setPages((prev) => [...prev, { id: nextId.current++, name, content }]);
    setOrder(undefined);
  }

  async function readFiles(files: FileList | File[] | null) {
    setError("");
    for (const f of Array.from(files || [])) {
      if (f.size > MAX_FILE) {
        setError(`${f.name} is too big to read here.`);
        continue;
      }
      try {
        addPage(f.name, await f.text());
      } catch {
        setError(`Couldn't read ${f.name}.`);
      }
    }
  }

  /** A copied page carries more than its text (names behind pictures, for one). Use whichever half says more. */
  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const html = e.clipboardData.getData("text/html");
    if (!html) return;
    const today = new Date();
    const plain = readBirthdayText(e.clipboardData.getData("text/plain"), { today }).rows.length;
    if (readBirthdayPage(html, { today }).rows.length > plain) {
      e.preventDefault();
      addPage("Pasted page", html);
    }
  }

  function startOver() {
    setText("");
    setPages([]);
    setFixed([]);
    setFixedLines(new Set());
    setOrder(undefined);
    setTicked(new Set());
    setWho(new Map());
    setSaved(new Set());
    setQuery("");
    setMonth(0);
    setLimit(PAGE);
    setError("");
    setResult(null);
    soFar.current = { added: [], skipped: [] };
    router.refresh();
  }

  async function save() {
    setError("");
    const todo = picked;
    setSaving({ done: 0, total: todo.length });
    try {
      for (let i = 0; i < todo.length; i += BATCH) {
        const part = todo.slice(i, i + BATCH);
        const res = await addPickedBirthdays(
          part.map((r) => {
            const id = who.get(r.key);
            return { name: r.name, month: r.month, day: r.day, year: r.year, contactId: id && id !== "new" ? id : null };
          })
        );
        soFar.current = { added: [...soFar.current.added, ...res.added], skipped: [...soFar.current.skipped, ...res.skipped] };
        setSaved((prev) => new Set([...prev, ...part.map((r) => r.key)]));
        setSaving({ done: i + part.length, total: todo.length });
      }
      setResult(soFar.current);
    } catch (e) {
      const n = soFar.current.added.length;
      setError(`${e instanceof Error && e.message.length < 120 ? e.message : "Couldn't save."}${n ? ` ${n} added so far; tap Add to carry on.` : ""}`);
    }
    setSaving(null);
  }

  if (result) return <Done result={result} calendarId={googleCalendarId} onAgain={startOver} />;

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24">
      <Link href="/settings" className="text-sm text-muted hover:text-ink">
        ← Settings
      </Link>
      <h1 className="font-display text-2xl md:text-3xl mt-3 mb-2">Add birthdays from a list</h1>
      <p className="text-sm text-muted mb-5">
        Paste a list of birthdays, like your Facebook birthdays page, and tick the people you want. The list is read on
        this device, and only the people you tick are saved.
      </p>

      <section id="paste-box" className="mb-6">
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOrder(undefined);
          }}
          onPaste={onPaste}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            readFiles(e.dataTransfer.files);
          }}
          aria-label="Your list"
          placeholder={"Paste here, or drop a saved page.\nMaria Lopez, January 5"}
          rows={hasInput ? 4 : 6}
          className="w-full rounded-lg bg-surface border border-line px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-accent/50"
        />
        {pages.map((p) => (
          <p key={p.id} className="flex items-center justify-between gap-3 text-xs text-muted mt-1">
            <span className="truncate">{p.name}</span>
            <button onClick={() => setPages((prev) => prev.filter((x) => x.id !== p.id))} className="shrink-0 hover:text-ink">
              Remove
            </button>
          </p>
        ))}
        <div className="flex items-center gap-4 mt-2">
          <label className="text-sm px-3 py-2 rounded-lg border border-line cursor-pointer hover:border-ink/40 focus-within:ring-2 focus-within:ring-accent/50">
            Choose a saved page
            <input
              type="file"
              multiple
              accept=".html,.htm,.mht,.mhtml,.txt,.csv,text/html,text/plain,text/csv"
              className="sr-only"
              onChange={(e) => {
                readFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {hasInput && (
            <button onClick={startOver} className="text-sm text-muted hover:text-ink">
              Start over
            </button>
          )}
        </div>
      </section>

      {!hasInput && <HowTo />}

      {hasInput && parsed.order && (
        <OrderQuestion order={parsed.order} onPick={setOrder} />
      )}

      {hasInput && !undecided && (
        <>
          <p id="paste-found" className="text-sm mb-3" role="status">
            {rows.length ? (
              <>
                <b className="font-medium">{plural(rows.length, "birthday")} found</b>
                <span className="text-muted">
                  {hereCount > 0 && ` · ${hereCount} already in PingPath`}
                  {unread.length > 0 && (
                    <>
                      {" · "}
                      <a href="#paste-unread">
                        <span className="text-accent">{plural(unread.length, "line")} to check</span>
                      </a>
                    </>
                  )}
                </span>
              </>
            ) : (
              <span className="text-muted">
                No birthdays found in this yet. Each person needs a name and a month and day, like “Maria Lopez, January 5”.
              </span>
            )}
          </p>

          {rows.length > 0 && (
            <>
              <div className="grid grid-cols-[1fr_auto] gap-2 mb-2">
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE);
                  }}
                  placeholder="Search names"
                  aria-label="Search names"
                  className={field}
                />
                <select
                  value={month}
                  onChange={(e) => {
                    setMonth(Number(e.target.value));
                    setLimit(PAGE);
                  }}
                  aria-label="Which month"
                  className={field}
                >
                  <option value={0}>All months</option>
                  {MONTH_NAMES.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs mb-3">
                <button onClick={() => tickShown(true)} disabled={!tickable.length} className="text-accent disabled:opacity-50">
                  Tick all {tickable.length} shown
                </button>
                <button onClick={() => tickShown(false)} className="text-muted hover:text-ink">
                  Untick them
                </button>
                {hereCount > 0 && (
                  <label className="flex items-center gap-1.5 text-muted min-h-[44px] sm:min-h-0">
                    <input type="checkbox" checked={hideHere} onChange={(e) => setHideHere(e.target.checked)} />
                    Hide ones already here
                  </label>
                )}
              </div>

              <ul id="paste-list" className="rounded-xl border border-line divide-y divide-line">
                {shown.slice(0, limit).map((r) => (
                  <PersonRow
                    key={r.key}
                    row={r}
                    ticked={ticked.has(r.key)}
                    saved={saved.has(r.key)}
                    who={who.get(r.key)}
                    contacts={contacts}
                    held={held}
                    onToggle={toggle}
                    onChoose={choose}
                  />
                ))}
                {!shown.length && <li className="px-3 py-3 text-sm text-muted">Nobody matches.</li>}
              </ul>
              {shown.length > limit && (
                <button onClick={() => setLimit((n) => n + PAGE)} className="text-sm text-accent mt-3">
                  Show {Math.min(PAGE, shown.length - limit)} more of {shown.length - limit}
                </button>
              )}
            </>
          )}

          <Unread
            lines={unread}
            skipped={parsed.skipped}
            onFix={(line, row) => {
              setFixed((prev) => [...prev, row]);
              setFixedLines((prev) => new Set(prev).add(line.text));
              setTicked((prev) => new Set(prev).add(keyOf(row)));
            }}
          />
        </>
      )}

      {error && (
        <p className="text-sm text-rust mt-4" role="alert">
          {error}
        </p>
      )}

      {picked.length > 0 && !undecided && (
        <ActionBar>
          {open.length > 0 && (
            <div className="flex items-center justify-between gap-3 mb-2 text-xs">
              <span className="text-accent">
                {plural(open.length, "person needs", "people need")} an answer: same person, or someone new?
              </span>
              {easy.length > 1 && (
                <button
                  onClick={() =>
                    setWho((prev) => {
                      const next = new Map(prev);
                      for (const r of easy) next.set(r.key, onlyExact(r)!);
                      return next;
                    })
                  }
                  className="text-accent underline shrink-0"
                >
                  Same person for {easy.length} exact names
                </button>
              )}
            </div>
          )}
          <button
            onClick={save}
            disabled={!!saving || open.length > 0}
            className="w-full text-sm px-4 py-2.5 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-50"
          >
            {saving ? `Adding ${saving.done} of ${saving.total}…` : `Add ${plural(picked.length, "birthday")}`}
          </button>
        </ActionBar>
      )}
    </div>
  );
}

/** The one contact with exactly this name, when there's no doubt which and they have no birthday yet. */
function onlyExact(r: Row): string | null {
  const exact = r.match.people.filter((p) => p.exact);
  return exact.length === 1 && !exact[0].has ? exact[0].id : null;
}

function HowTo() {
  return (
    <section id="paste-howto" className="rounded-xl border border-line p-4">
      <h2 className="font-display text-lg">From Facebook</h2>
      <ol className="text-sm text-muted mt-2 space-y-1.5 list-decimal pl-5">
        <li>On a computer, open your Facebook birthdays page and scroll to the end so every month loads.</li>
        <li>Select everything on the page and copy it, then paste it above.</li>
        <li>
          If names come through without dates, save the page instead (Ctrl+S, or ⌘S on a Mac) and drop the file above.
        </li>
      </ol>
      <p className="text-sm text-muted mt-3">
        Any other list works too: one person per line, dates above the names, or a spreadsheet.
      </p>
    </section>
  );
}

function OrderQuestion({
  order,
  onPick,
}: {
  order: { value: LineOrder; sure: boolean; samples: Record<LineOrder, PasteRow | null> };
  onPick: (o: LineOrder) => void;
}) {
  const say = (r: PasteRow | null) => (r ? `${r.name} is ${formatMonthDay(r.month, r.day)}` : null);
  const options = (["name-first", "date-first"] as const).filter((o) => order.samples[o]);
  if (options.length < 2) return null;
  return (
    <section className={`rounded-xl border p-3 mb-4 ${order.sure ? "border-line" : "border-accent/50 bg-accent/10"}`}>
      <p className="text-sm">{order.sure ? "Names and dates are on separate lines. Is this right?" : "Which is right? Your list can be read two ways."}</p>
      <div className="flex flex-wrap gap-2 mt-2" role="group" aria-label="How the list reads">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onPick(o)}
            aria-pressed={order.sure && order.value === o}
            className={`text-sm px-3 py-1.5 rounded-lg border text-left ${
              order.sure && order.value === o ? "border-accent text-accent bg-accent/10" : "border-line hover:border-ink/40"
            }`}
          >
            {say(order.samples[o])}
          </button>
        ))}
      </div>
    </section>
  );
}

const PersonRow = memo(function PersonRow({
  row,
  ticked,
  saved,
  who,
  contacts,
  held,
  onToggle,
  onChoose,
}: {
  row: Row;
  ticked: boolean;
  saved: boolean;
  who: Who;
  contacts: MatchContact[];
  held: HeldBirthday[];
  onToggle: (key: string) => void;
  onChoose: (key: string, id: string) => void;
}) {
  const [searching, setSearching] = useState(false);
  const { match } = row;
  const locked = !!match.repeat || saved;
  const linked = who && who !== "new" ? contacts.find((c) => c.id === who) : null;
  const note = saved
    ? "Added"
    : match.repeat
      ? match.repeat.ignored
        ? "You ignored this one on Home"
        : match.repeat.name === row.name
          ? "Already in PingPath"
          : `Already in PingPath as ${match.repeat.name}`
      : match.differs
        ? `PingPath has ${formatMonthDay(match.differs.month, match.differs.day)} for ${match.differs.name}`
        : match.sameDay
          ? `“${match.sameDay}” is already in PingPath on this day`
          : null;

  return (
    <li className={locked ? "opacity-60" : ""}>
      <label className={`flex items-center gap-3 px-3 py-2.5 ${locked ? "" : "cursor-pointer hover:bg-surface-2/60"}`}>
        <input
          type="checkbox"
          checked={ticked && !locked}
          disabled={locked}
          onChange={() => onToggle(row.key)}
          className="w-5 h-5 shrink-0 accent-[var(--accent)]"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm break-words">{row.name}</span>
          {note && <span className={`block text-xs ${match.differs && !locked ? "text-rust" : "text-muted"}`}>{note}</span>}
          {row.relative && !locked && (
            <span className="block text-xs text-muted">The list said “today” or “tomorrow”, so check the date</span>
          )}
        </span>
        <span className="text-sm text-muted tabular-nums shrink-0">{formatMonthDay(row.month, row.day, row.year)}</span>
      </label>

      {ticked && !locked && (
        <div className="pl-11 pr-3 pb-3 pt-0.5">
          {match.people.length > 0 && !linked && !searching && (
            <div role="group" aria-label={`Who is ${row.name}?`}>
              <p className={`text-xs mb-1.5 ${who ? "text-muted" : "text-accent"}`}>Is this someone you already have?</p>
              <div className="flex flex-wrap gap-1.5">
                {match.people.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onChoose(row.key, p.id)}
                    disabled={!!p.has}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-line text-left hover:border-ink/40 disabled:opacity-50"
                  >
                    {p.full_name}
                    <span className="text-muted">
                      {p.has ? ` · has ${formatMonthDay(p.has.month, p.has.day)}` : p.phone ? ` · ${p.phone}` : ""}
                    </span>
                  </button>
                ))}
                <button
                  onClick={() => onChoose(row.key, "new")}
                  aria-pressed={who === "new"}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border ${
                    who === "new" ? "border-accent text-accent bg-accent/10" : "border-line hover:border-ink/40"
                  }`}
                >
                  Someone new
                </button>
              </div>
            </div>
          )}
          {searching ? (
            <PersonSearch
              contacts={contacts}
              held={held}
              onClose={() => setSearching(false)}
              onPick={(id) => {
                onChoose(row.key, id);
                setSearching(false);
              }}
            />
          ) : linked ? (
            <p className="text-xs text-muted">
              Goes on <span className="text-ink">{linked.full_name}</span>
              {linked.phone && ` · ${linked.phone}`}{" "}
              <button onClick={() => onChoose(row.key, match.people.length ? "" : "new")} className="text-accent ml-1">
                Change
              </button>
            </p>
          ) : (
            <p className={`text-xs text-muted ${match.people.length ? "mt-1.5" : ""}`}>
              {!match.people.length && "Added as a new contact. "}
              <button onClick={() => setSearching(true)} className="text-accent">
                Find someone else
              </button>
            </p>
          )}
        </div>
      )}
    </li>
  );
});

function PersonSearch({
  contacts,
  held,
  onPick,
  onClose,
}: {
  contacts: MatchContact[];
  held: HeldBirthday[];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const taken = useMemo(() => new Set(held.map((h) => h.contact_id)), [held]);
  const q = normalizeName(query);
  const found = q
    ? contacts.filter((c) => normalizeName(c.full_name).includes(q) || (c.nickname && normalizeName(c.nickname).includes(q))).slice(0, 8)
    : [];
  return (
    <div>
      <div className="flex gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your contacts"
          aria-label="Search your contacts"
          className={`${field} flex-1 text-base sm:text-sm`}
        />
        <button onClick={onClose} className="text-xs text-muted hover:text-ink">
          Cancel
        </button>
      </div>
      <ul className="mt-1">
        {found.map((c) => (
          <li key={c.id}>
            <button
              onClick={() => onPick(c.id)}
              disabled={taken.has(c.id)}
              className="w-full text-left text-sm px-2 py-1.5 rounded-lg hover:bg-surface-2 disabled:opacity-50"
            >
              {c.full_name}
              <span className="text-xs text-muted">{taken.has(c.id) ? " · has a birthday" : c.phone ? ` · ${c.phone}` : ""}</span>
            </button>
          </li>
        ))}
        {q && !found.length && <li className="text-xs text-muted px-2 py-1.5">No contacts match.</li>}
      </ul>
    </div>
  );
}

/** Lines that couldn't be read, each with a way to finish it by hand. */
function Unread({
  lines,
  skipped,
  onFix,
}: {
  lines: UnreadLine[];
  skipped: string[];
  onFix: (line: UnreadLine, row: PasteRow) => void;
}) {
  const [limit, setLimit] = useState(50);
  if (!lines.length && !skipped.length) return null;
  return (
    <section id="paste-unread" className="mt-6 scroll-mt-24">
      {lines.length > 0 && (
        <>
          <h2 className="font-display text-lg">{plural(lines.length, "line")} to check</h2>
          <p className="text-xs text-muted mt-1 mb-2">
            PingPath couldn&apos;t tell a name and a date here. Tap one to add it by hand, or leave it out.
          </p>
          <ul className="rounded-xl border border-line divide-y divide-line">
            {lines.slice(0, limit).map((u) => (
              <UnreadRow key={`${u.text}|${u.month}|${u.why}`} line={u} onFix={onFix} />
            ))}
          </ul>
          {lines.length > limit && (
            <button onClick={() => setLimit((n) => n + 50)} className="text-sm text-accent mt-2">
              Show more
            </button>
          )}
        </>
      )}
      {skipped.length > 0 && (
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer">{plural(skipped.length, "heading or button", "headings and buttons")} left out</summary>
          <p className="mt-2 break-words">{skipped.join(" · ")}</p>
        </details>
      )}
    </section>
  );
}

function UnreadRow({ line, onFix }: { line: UnreadLine; onFix: (line: UnreadLine, row: PasteRow) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(line.text);
  const [date, setDate] = useState<SimpleDate | null>(line.month ? { month: line.month, day: 0, year: null } : null);
  const ready = name.trim() && isCompleteDate(date);
  return (
    <li className="px-3 py-2.5">
      <button onClick={() => setEditing((v) => !v)} aria-expanded={editing} className="w-full text-left">
        <span className="block text-sm break-words">{line.text}</span>
        <span className="block text-xs text-muted">
          {line.why}
          {line.month ? ` · under ${MONTH_NAMES[line.month - 1]}` : ""}
        </span>
      </button>
      {editing && (
        <div className="mt-2 space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" className={`${field} w-full`} />
          <OccasionDateInput idPrefix={`fix-${normalizeName(line.text).replace(/ /g, "-").slice(0, 40)}`} value={date} onChange={setDate} />
          <button
            disabled={!ready}
            onClick={() => ready && onFix(line, { name: name.trim().slice(0, 120), month: date!.month, day: date!.day, year: date!.year })}
            className="text-xs px-3 py-1.5 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-50"
          >
            Add to the list, ticked
          </button>
        </div>
      )}
    </li>
  );
}

function Done({ result, calendarId, onAgain }: { result: AddResult; calendarId: string | null; onAgain: () => void }) {
  const [undoing, setUndoing] = useState<"" | "ask" | "busy" | "done">("");
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const { added, skipped } = result;
  const fresh = added.filter((a) => a.isNew).length;

  function download() {
    const url = URL.createObjectURL(new Blob([birthdaysToIcs(added)], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "pingpath-birthdays.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function undo() {
    setError("");
    setUndoing("busy");
    try {
      for (let i = 0; i < added.length; i += BATCH) await undoPickedBirthdays(added.slice(i, i + BATCH));
      setUndoing("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't undo.");
      setUndoing("");
    }
  }

  const link = (a: Added) => googleCalendarEventLink({ ...a, kind: "birthday", calendarId });

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24">
      <h1 className="font-display text-2xl md:text-3xl mb-2">
        {undoing === "done" ? "Taken back" : `${plural(added.length, "birthday")} added`}
      </h1>
      {undoing === "done" ? (
        <p className="text-sm text-muted mb-5">Those birthdays and the contacts made for them are gone from PingPath.</p>
      ) : (
        <>
          <p className="text-sm text-muted mb-5">
            {fresh > 0 && `${plural(fresh, "new contact")}${added.length > fresh ? `, ${added.length - fresh} you already had` : ""}. `}
            They&apos;re on Home and in your birthday alerts.
          </p>
          {skipped.length > 0 && (
            <div className="rounded-xl border border-rust/40 bg-rust/10 px-3 py-2.5 text-sm mb-5">
              <p>{plural(skipped.length, "wasn't", "weren't")} added:</p>
              <ul className="text-xs text-muted mt-1 space-y-0.5">
                {skipped.map((s, i) => (
                  <li key={i}>
                    {s.name}: {s.why}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {added.length > 0 && (
            <section id="paste-google" className="rounded-xl border border-line p-4 mb-5">
              <h2 className="font-display text-lg">Put them in Google Calendar too</h2>
              <p className="text-sm text-muted mt-1">
                Tap a name to open a yearly event ready to save. Or on a computer, download one file for everyone, then in
                Google Calendar open Settings › Import &amp; export and pick your birthdays calendar.
              </p>
              <button onClick={download} className="mt-3 text-sm px-4 py-2 rounded-lg border border-accent/50 text-accent font-medium hover:bg-accent/10">
                Download calendar file
              </button>
              <ul className="mt-3 divide-y divide-line">
                {added.map((a) => (
                  <li key={a.id}>
                    <a
                      href={link(a)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setOpened((prev) => new Set(prev).add(a.id))}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-accent"
                    >
                      <span className="min-w-0 break-words">
                        {a.name} <span className="text-muted">· {formatMonthDay(a.month, a.day, a.year)}</span>
                      </span>
                      <span className={`text-xs shrink-0 ${opened.has(a.id) ? "text-muted" : "text-accent"}`}>
                        {opened.has(a.id) ? "Opened" : "Add ↗"}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {error && <p className="text-sm text-rust mb-3">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/home" className="text-sm px-4 py-2 rounded-lg bg-accent font-medium hover:bg-accent-hover">
          <span className="text-bg">Go to Home</span>
        </Link>
        <button onClick={onAgain} className="text-sm px-4 py-2 rounded-lg border border-line">
          Add more
        </button>
        {added.length > 0 && undoing === "" && (
          <button onClick={() => setUndoing("ask")} className="text-sm text-muted hover:text-ink">
            Undo
          </button>
        )}
        {undoing === "ask" && (
          <span className="text-sm">
            Take all {added.length} back out?{" "}
            <button onClick={undo} className="text-rust font-medium mx-2">
              Yes, undo
            </button>
            <button onClick={() => setUndoing("")} className="text-muted">
              Keep them
            </button>
          </span>
        )}
        {undoing === "busy" && <span className="text-sm text-muted">Undoing…</span>}
      </div>
    </div>
  );
}
