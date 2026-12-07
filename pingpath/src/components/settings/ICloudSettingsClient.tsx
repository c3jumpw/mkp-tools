"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CardData } from "@/lib/vcard";
import type { SyncResult } from "@/lib/icloudSync";
import { syncICloud } from "@/lib/icloudClient";
import {
  addICloudCards,
  connectICloud,
  disconnectICloud,
  setICloudCardsIgnored,
} from "@/app/(app)/settings/iphone/actions";

export type ICloudLinkView = {
  apple_id: string;
  last_synced_at: string | null;
  last_error: string | null;
  last_result: SyncResult | null;
  baseline_done: boolean;
  created_at: string;
  /** False after the switch to encrypted storage, until a new password is pasted. */
  has_password?: boolean;
};

export type WaitingCard = { href: string; data: CardData };

function ago(iso: string | null): string {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString();
}

const inputClass =
  "w-full rounded-lg bg-surface-2 border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50";

/**
 * Settings › iPhone contacts: connect iCloud with an app-specific password,
 * see how the sync is doing, and decide about iPhone contacts that aren't in
 * PingPath yet.
 */
export default function ICloudSettingsClient({
  link,
  waiting,
  ignored,
}: {
  link: ICloudLinkView | null;
  waiting: WaitingCard[];
  ignored: WaitingCard[];
}) {
  const router = useRouter();
  const [appleId, setAppleId] = useState(link?.apple_id ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<string>("");
  const [syncing, setSyncing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [changing, setChanging] = useState(false);
  const needsPassword = !!link && link.has_password === false;
  const busy = syncing || pending;

  async function runSync() {
    setError("");
    setSyncing(true);
    setProgress("Reading your iPhone contacts…");
    try {
      const r = await syncICloud((p) =>
        setProgress(
          p.done
            ? ""
            : `Reading your iPhone contacts… ${Math.max(0, p.cards - p.remaining).toLocaleString()} of ${p.cards.toLocaleString()}`
        )
      );
      setProgress(
        `Synced ${r.cards.toLocaleString()} iPhone contacts.` +
          (r.created ? ` ${r.created} new.` : "") +
          (r.updated ? ` ${r.updated} updated.` : "")
      );
    } catch (e) {
      setProgress("");
      setError(e instanceof Error ? e.message : "Sync failed.");
    } finally {
      setSyncing(false);
      router.refresh();
    }
  }

  function connect() {
    setError("");
    startTransition(async () => {
      const res = await connectICloud(appleId, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPassword("");
      setChanging(false);
      router.refresh();
      await runSync();
    });
  }

  const connectForm = (
    <section className="rounded-xl border border-line p-4 space-y-3">
      <h2 className="font-display text-lg">
        {needsPassword ? "Paste a new app-specific password" : link ? "Change Apple ID or password" : "Connect your iPhone contacts"}
      </h2>
      {needsPassword && (
        <p className="text-sm rounded-lg border border-accent/40 bg-accent/10 px-3 py-2">
          PingPath now keeps this password encrypted. On account.apple.com, revoke the old PingPath password, make a new
          one, and paste it below. Your matched contacts and settings stay as they are.
        </p>
      )}
      <ol className="text-sm text-muted space-y-1.5 list-decimal pl-5">
        <li>
          On your iPhone, check Settings › your name › iCloud has <b className="text-ink">Contacts</b> turned on.
        </li>
        <li>
          Go to{" "}
          <a href="https://account.apple.com" target="_blank" rel="noreferrer">
            <span className="text-accent">account.apple.com</span>
          </a>
          , open <b className="text-ink">Sign-In and Security › App-Specific Passwords</b>, and make one called PingPath.
        </li>
        <li>Paste it below with the email you use for your Apple ID.</li>
      </ol>
      <div>
        <label htmlFor="icloud-apple-id" className="block text-xs text-muted mb-1">
          Apple ID email
        </label>
        <input
          id="icloud-apple-id"
          type="email"
          value={appleId}
          onChange={(e) => setAppleId(e.target.value)}
          autoComplete="username"
          placeholder="you@icloud.com"
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="icloud-password" className="block text-xs text-muted mb-1">
          App-specific password
        </label>
        <input
          id="icloud-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="abcd-efgh-ijkl-mnop"
          className={`${inputClass} font-mono`}
        />
        <p className="text-xs text-muted mt-1">
          Not your Apple ID password. PingPath encrypts it with a key only its server has, and never shows it again.
          You can revoke it on account.apple.com any time.
        </p>
      </div>
      {error && <p className="text-sm text-rust">{error}</p>}
      <div className="flex gap-2">
        <button
          onClick={connect}
          disabled={busy || !appleId.trim() || !password.trim()}
          className="text-sm px-4 py-2 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Checking with iCloud…" : link ? "Save and sync" : "Connect and sync"}
        </button>
        {link && !needsPassword && (
          <button onClick={() => setChanging(false)} className="text-sm px-4 py-2 rounded-lg border border-line">
            Cancel
          </button>
        )}
      </div>
    </section>
  );

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24">
      <Link href="/settings" className="text-sm text-muted hover:text-ink">
        ← Settings
      </Link>
      <h1 className="font-display text-2xl md:text-3xl mt-3 mb-2">iPhone contacts</h1>
      <p className="text-sm text-muted mb-6">
        PingPath reads the contacts on your iPhone (through iCloud) so new people show up here on their own. It only
        reads: nothing you do in PingPath changes your iPhone.
      </p>

      {!link || changing || needsPassword ? (
        connectForm
      ) : (
        <>
          <section className="rounded-xl border border-line px-4 py-3.5 mb-4" id="icloud-status">
            <p className="text-sm font-medium truncate">{link.apple_id}</p>
            <p className="text-xs text-muted">Last synced {ago(link.last_synced_at)}</p>
            {link.last_result && !link.last_error && (
              <p className="text-xs text-muted mt-1">
                {link.last_result.cards.toLocaleString()} on your iPhone · {link.last_result.linked.toLocaleString()}{" "}
                matched to contacts
                {link.last_result.waiting > 0 && ` · ${link.last_result.waiting} waiting below`}
              </p>
            )}
            {link.last_error && !syncing && <p className="text-xs text-rust mt-1">{link.last_error}</p>}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button
                onClick={runSync}
                disabled={busy}
                className="text-sm px-3 py-1.5 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-50"
              >
                {syncing ? "Syncing…" : "Sync now"}
              </button>
              <button
                onClick={() => setChanging(true)}
                className="text-sm px-3 py-1.5 rounded-lg border border-line text-muted hover:text-ink"
              >
                Change password
              </button>
              <button
                onClick={() => setConfirmDisconnect(true)}
                className="text-sm px-3 py-1.5 rounded-lg text-muted hover:text-rust"
              >
                Disconnect
              </button>
            </div>
            {progress && <p className="text-sm text-moss mt-3">{progress}</p>}
            {error && <p className="text-sm text-rust mt-3">{error}</p>}
            {confirmDisconnect && (
              <div className="mt-3 rounded-lg border border-rust/40 bg-rust/10 px-3 py-2.5 text-xs">
                Disconnect your iPhone? PingPath forgets the password and stops syncing. Your contacts in PingPath stay
                as they are.
                <div className="flex gap-3 mt-2">
                  <button
                    onClick={() =>
                      startTransition(async () => {
                        await disconnectICloud();
                        setConfirmDisconnect(false);
                        setAppleId("");
                        router.refresh();
                      })
                    }
                    disabled={busy}
                    className="text-rust font-medium"
                  >
                    Disconnect
                  </button>
                  <button onClick={() => setConfirmDisconnect(false)} className="text-muted">
                    Keep it
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-line bg-surface/40 px-4 py-3 mb-6 text-sm text-muted space-y-1.5">
            <p className="text-ink font-medium">How it works</p>
            <p>• Someone new on your iPhone comes into PingPath marked New, ready in Review.</p>
            <p>
              • A change on your iPhone (a new number, a fixed name) updates PingPath, unless you&apos;ve changed that
              same detail in PingPath. Your PingPath edits always win.
            </p>
            <p>• Someone deleted from your iPhone stays in PingPath, flagged “Not in latest list” in Review.</p>
            <p>• It syncs on its own when you open PingPath (every 4 hours at most), or tap Sync now.</p>
          </section>

          <WaitingList waiting={waiting} ignored={ignored} busy={busy} />
        </>
      )}
    </div>
  );
}

function CardLine({ card }: { card: CardData }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-sm truncate">{card.name || "No name"}</span>
      <span className="block text-xs text-muted truncate">
        {card.phones.map((p) => p.number + (p.label ? ` · ${p.label}` : "")).join(", ") || card.email || "No number"}
      </span>
    </span>
  );
}

function WaitingList({ waiting, ignored, busy }: { waiting: WaitingCard[]; ignored: WaitingCard[]; busy: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      waiting
        .filter((c) => !done.has(c.href))
        .filter(
          (c) =>
            !q ||
            c.data.name.toLowerCase().includes(q) ||
            c.data.phones.some((p) => p.number.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "\u0000"))
        ),
    [waiting, done, q]
  );
  const left = waiting.filter((c) => !done.has(c.href));
  const stillIgnored = ignored.filter((c) => !done.has(c.href));

  function act(hrefs: string[], what: "add" | "ignore" | "restore") {
    setError("");
    startTransition(async () => {
      try {
        if (what === "add") await addICloudCards(hrefs);
        else await setICloudCardsIgnored(hrefs, what === "ignore");
        setDone((d) => new Set([...d, ...hrefs]));
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "That didn't save.");
      }
    });
  }

  if (!waiting.length && !ignored.length) return null;
  return (
    <section id="icloud-waiting">
      <h2 className="font-display text-lg mb-1">
        On your iPhone, not in PingPath <span className="text-muted text-base">{left.length}</span>
      </h2>
      <p className="text-sm text-muted mb-3">
        These were on your iPhone when you connected but aren&apos;t in PingPath, often people you left out when you
        cleaned up your list. Add the ones you want; ignore the rest. Nothing is added until you say so.
      </p>
      {error && <p className="text-sm text-rust mb-2">{error}</p>}
      {left.length > 0 && (
        <>
          <div className="flex gap-2 mb-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a name or number"
              aria-label="Find a name or number"
              className={inputClass}
            />
            <button
              disabled={busy || pending}
              onClick={() => {
                if (confirm(`Ignore all ${left.length}? You can still add any of them later from the ignored list.`))
                  act(
                    left.map((c) => c.href),
                    "ignore"
                  );
              }}
              className="shrink-0 text-sm px-3 py-2 rounded-lg border border-line whitespace-nowrap"
            >
              Ignore all
            </button>
          </div>
          <div className="rounded-xl border border-line divide-y divide-line mb-4">
            {shown.slice(0, 200).map((c) => (
              <div key={c.href} className="flex items-center gap-3 px-3 py-2.5">
                <CardLine card={c.data} />
                <button
                  disabled={pending}
                  onClick={() => act([c.href], "ignore")}
                  className="shrink-0 text-xs px-2.5 py-1.5 rounded-md border border-line text-muted hover:text-ink"
                >
                  Ignore
                </button>
                <button
                  disabled={pending}
                  onClick={() => act([c.href], "add")}
                  className="shrink-0 text-xs px-2.5 py-1.5 rounded-md bg-accent/15 hover:bg-accent/25"
                >
                  <span className="text-accent">Add</span>
                </button>
              </div>
            ))}
            {shown.length > 200 && <p className="px-3 py-2 text-xs text-muted">Showing 200. Search to find others.</p>}
            {!shown.length && <p className="px-3 py-3 text-sm text-muted">No one matches that.</p>}
          </div>
        </>
      )}
      {stillIgnored.length > 0 && (
        <details className="rounded-xl border border-line">
          <summary className="cursor-pointer px-4 py-3 text-sm text-muted">Ignored ({stillIgnored.length})</summary>
          <div className="border-t border-line divide-y divide-line max-h-80 overflow-y-auto scroll-thin">
            {stillIgnored.map((c) => (
              <div key={c.href} className="flex items-center gap-3 px-3 py-2.5">
                <CardLine card={c.data} />
                <button
                  disabled={pending}
                  onClick={() => act([c.href], "add")}
                  className="shrink-0 text-xs px-2.5 py-1.5 rounded-md border border-line"
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
