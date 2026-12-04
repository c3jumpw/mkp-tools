"use client";

import type { PhoneEntry } from "@/lib/types";
import { PHONE_LABEL_SUGGESTIONS } from "@/lib/types";

/**
 * Every number a contact has, each with a label. The first one is the main
 * number (used for texts and calls); "Make main" moves another to the top.
 * Label suggestions show under any number that doesn't have a label yet.
 */
export default function PhonesEditor({
  id,
  phones,
  onChange,
  inputClassName = "w-full rounded-lg bg-surface border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50",
}: {
  id: string;
  phones: PhoneEntry[];
  onChange: (phones: PhoneEntry[]) => void;
  inputClassName?: string;
}) {
  const rows = phones.length ? phones : [{ label: "", number: "" }];

  function set(i: number, patch: Partial<PhoneEntry>) {
    onChange(rows.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  }
  function remove(i: number) {
    onChange(rows.filter((_, j) => j !== i));
  }
  function makeMain(i: number) {
    onChange([rows[i], ...rows.filter((_, j) => j !== i)]);
  }

  return (
    <div id={id} className="space-y-3">
      {rows.map((p, i) => (
        <div key={i}>
          <div className="grid grid-cols-[1fr_7.5rem_auto] gap-2 items-center">
            <input
              id={`${id}-number-${i}`}
              type="tel"
              value={p.number}
              onChange={(e) => set(i, { number: e.target.value })}
              placeholder={i === 0 ? "Main number" : "Another number"}
              aria-label={i === 0 ? "Main number" : `Number ${i + 1}`}
              className={inputClassName}
            />
            <input
              id={`${id}-label-${i}`}
              value={p.label}
              onChange={(e) => set(i, { label: e.target.value })}
              maxLength={30}
              placeholder="Label"
              aria-label={`Label for number ${i + 1}`}
              autoComplete="off"
              className={inputClassName}
            />
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label={`Remove number ${i + 1}`}
              className="w-8 h-8 rounded-md text-muted hover:text-rust text-lg leading-none"
            >
              ×
            </button>
          </div>
          <div className="flex items-center gap-1 mt-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {i === 0 ? (
              <span className="shrink-0 text-[11px] px-2 py-0.5 rounded-full bg-accent/15 text-accent">Main</span>
            ) : (
              <button
                type="button"
                onClick={() => makeMain(i)}
                style={{ minHeight: 26 }}
                className="shrink-0 whitespace-nowrap text-[11px] px-2 py-0.5 rounded-full border border-line text-muted hover:text-ink"
              >
                Make main
              </button>
            )}
            {!p.label.trim() &&
              PHONE_LABEL_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => set(i, { label: s })}
                  // Overrides the global 44px touch minimum: these sit in a compact row.
                  style={{ minHeight: 26 }}
                  className="shrink-0 whitespace-nowrap text-[11px] px-2 py-0.5 rounded-full border border-dashed border-line text-muted hover:text-ink"
                >
                  {s}
                </button>
              ))}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...rows, { label: "", number: "" }])}
        className="text-xs text-accent hover:text-accent-hover"
      >
        + Add number
      </button>
    </div>
  );
}
