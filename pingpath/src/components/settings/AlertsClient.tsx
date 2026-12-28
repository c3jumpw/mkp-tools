"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { nextBirthdayAlert, type AlertOccasion } from "@/lib/birthdayAlert";
import { alertState, sendTestAlert, turnOffAlerts, turnOnAlerts, type AlertState } from "@/lib/push";

const STATE_TEXT: Record<AlertState, string> = {
  install: "First, put PingPath on your Home Screen",
  unsupported: "This browser can't show alerts",
  blocked: "Notifications are blocked for PingPath",
  off: "Off on this device",
  on: "On for this device",
};

/** Settings › Birthday alerts. `sample` pins the state for the tour's screen. */
export default function AlertsClient({ birthdays, sample }: { birthdays: AlertOccasion[]; sample?: AlertState }) {
  const [state, setState] = useState<AlertState | null>(sample ?? null);
  const [now, setNow] = useState<Date | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the next alert depends on the time
    setNow(new Date());
    if (!sample) alertState().then(setState, () => setState("off"));
  }, [sample]);

  function run(work: () => Promise<string | null>, done: string) {
    setMessage(null);
    start(async () => {
      const problem = await work();
      setMessage(problem ? { text: problem, bad: true } : { text: done });
      setState(await alertState().catch(() => "off" as const));
    });
  }

  const next = now ? nextBirthdayAlert(birthdays, now) : null;

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24">
      <Link href="/settings" className="text-sm text-muted hover:text-ink">
        ← Settings
      </Link>
      <h1 className="font-display text-2xl md:text-3xl mt-3 mb-2">Birthday alerts</h1>
      <p className="text-sm text-muted mb-6">
        A notification at 9 AM Eastern when it&apos;s someone&apos;s birthday. PingPath only tells you; it never sends a
        wish itself.
      </p>

      <section id="alert-switch" className="rounded-xl border border-line p-4 mb-6">
        <p className="flex items-center gap-2 text-sm font-medium min-h-5" role="status">
          {state && (
            <span
              aria-hidden
              className={`w-2 h-2 rounded-full ${state === "on" ? "bg-moss" : state === "blocked" ? "bg-rust" : "bg-muted"}`}
            />
          )}
          {state ? STATE_TEXT[state] : "Checking this device…"}
        </p>

        {state === "install" && (
          <>
            <p className="text-sm text-muted mt-2">iPhones and iPads only allow alerts from an app on the Home Screen.</p>
            <ol className="text-sm mt-3 space-y-1.5 list-decimal pl-5 marker:text-muted">
              <li>Open this page in Safari and tap Share.</li>
              <li>Tap Add to Home Screen, then Add.</li>
              <li>Open PingPath from its new icon and sign in.</li>
              <li>Come back to Settings › Birthday alerts and turn them on.</li>
            </ol>
          </>
        )}
        {state === "unsupported" && (
          <p className="text-sm text-muted mt-2">
            Use PingPath on your phone, or in Chrome, Edge, Firefox or Safari on a computer. An iPhone needs iOS 16.4 or
            later.
          </p>
        )}
        {state === "blocked" && (
          <p className="text-sm text-muted mt-2">
            On a phone, open your phone&apos;s Settings › Notifications › PingPath and allow them. In a browser, tap the
            icon beside the web address and allow notifications. Then open this page again.
          </p>
        )}
        {state === "off" && (
          <button
            onClick={() => run(turnOnAlerts, "Alerts are on. Send a test to see one.")}
            disabled={pending}
            className="mt-3 text-sm px-4 py-2 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-50"
          >
            {pending ? "Turning on…" : "Turn on alerts"}
          </button>
        )}
        {state === "on" && (
          <>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                onClick={() => run(sendTestAlert, "Test sent. It should show in a few seconds.")}
                disabled={pending}
                className="text-sm px-4 py-2 rounded-lg bg-accent text-bg font-medium hover:bg-accent-hover disabled:opacity-50"
              >
                Send a test
              </button>
              <button
                onClick={() => run(turnOffAlerts, "Alerts are off on this device.")}
                disabled={pending}
                className="text-sm px-4 py-2 rounded-lg border border-line text-muted hover:text-ink disabled:opacity-50"
              >
                Turn off
              </button>
            </div>
            <p className="text-xs text-muted mt-3">
              Alerts show names on your lock screen, and keep coming after you sign out. Turn them off here to stop them.
            </p>
          </>
        )}
        {message && <p className={`text-sm mt-3 ${message.bad ? "text-rust" : "text-moss"}`}>{message.text}</p>}
      </section>

      {now && (
        <section id="next-alert" className="mb-6">
          <h2 className="font-display text-lg mb-2">{state === "on" ? "Your next alert" : "What the next one would say"}</h2>
          {next ? (
            <div className="rounded-xl border border-line bg-surface/60 p-4">
              <p className="text-xs text-muted">
                {new Date(next.day.y, next.day.m - 1, next.day.d).toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
                , 9 AM Eastern
              </p>
              <p className="text-sm font-medium mt-1.5 break-words">{next.title}</p>
              <p className="text-sm text-muted whitespace-pre-line break-words mt-0.5">{next.body}</p>
            </div>
          ) : (
            <p className="text-sm text-muted">No birthdays in PingPath yet.</p>
          )}
        </section>
      )}

      <section id="alert-rules" className="rounded-xl border border-line p-4">
        <h2 className="font-display text-lg">How it works</h2>
        <ul className="text-sm text-muted mt-2 space-y-1.5 list-disc pl-5">
          <li>
            <b className="text-ink font-medium">Sunday:</b> everyone with a birthday from that Sunday to Saturday.
          </li>
          <li>
            <b className="text-ink font-medium">Other days:</b> everyone whose birthday is that day.
          </li>
          <li>One alert a day at most, and none when nobody has a birthday.</li>
          <li>It leaves out dates you ignored, people marked Do not contact, and anyone you&apos;ve already wished this year.</li>
        </ul>
        <Link href="/settings/birthdays" className="inline-block text-sm mt-3">
          <span className="text-accent hover:text-accent-hover">Add birthdays from a list →</span>
        </Link>
      </section>
    </div>
  );
}
