/**
 * =========================================================================
 * changelog.js — release notes for What's new and the change log
 * =========================================================================
 * PURPOSE
 *   Every change to Mission Control gets a release here (see CLAUDE.md
 *   section 1). The newest release a device hasn't seen shows once in the
 *   What's new sheet; Menu > Change log lists them all.
 *
 * FORMAT (oldest first; append new releases at the END)
 *   { id: 'YYYY-MM-DD' (a second release that day: 'YYYY-MM-DD.2'),
 *     title, versions: 'app v1',
 *     items: [{ kind: 'new'|'improved'|'fixed'|'action', text }] }
 *   Write `text` from the person's side of the screen. No file names.
 *   This file ships to every browser: never put personal data in it.
 *
 * VERSION HISTORY
 *   v1  2026-12-04  First release.
 *   v2  2026-12-04  Release 2026-12-04.2: paycheck split, Unywebs earnings.
 * =========================================================================
 */
export const CHANGELOG = [
  {
    id: '2026-12-04',
    title: 'Mission Control moves to its own home',
    versions: 'app v1',
    items: [
      { kind: 'new', text: 'Mission Control now has its own address and can sit on your home screen like an app.' },
      { kind: 'new', text: 'Habits come in waves. Start with a few, and the next wave opens once you hold 10 of the last 14 days.' },
      { kind: 'new', text: 'Every habit can have a floor: the minimum that still counts on a hard day. Tap Floor instead of the check.' },
      { kind: 'new', text: 'A Plan tab with your 90-day sprint, phases, targets, monthly numbers, the weekly line for your accountability person, and Claude’s coach notes.' },
      { kind: 'improved', text: 'Debts now keep a log of each payment, so monthly progress is counted automatically.' },
      { kind: 'action', text: 'Sign in with the same email and password you use for PingPath and Circuit Book.' }
    ]
  },
  {
    id: '2026-12-04.2',
    title: 'Paycheck split and Unywebs earnings',
    versions: 'app v2',
    items: [
      { kind: 'new', text: 'Money, Analytics shows how each paycheck is split, and the dollar amounts once you add your net pay in Settings.' },
      { kind: 'new', text: 'Money, Analytics shows what one customer of each Unywebs product earns you, and how many cover your business bills.' },
      { kind: 'action', text: 'Add your net pay per check and how often you\u2019re paid in Menu, Settings.' }
    ]
  }
];
