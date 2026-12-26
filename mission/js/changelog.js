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
 *   v3  2026-12-25  Release 2026-12-25: the coach, goals, notes, Score, weekly
 *                   review.
 *   v4  2026-12-25  Release 2026-12-25.2: notifications, I'm stuck.
 *   v5  2026-12-25  Release 2026-12-25.3: original notes.
 *   v6  2026-12-25  Release 2026-12-25.4: the coach reads notes.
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
  },
  {
    id: '2026-12-25',
    title: 'Meet your coach',
    versions: 'app v3',
    items: [
      { kind: 'new', text: 'The app opens on your coach. Check in morning and evening: he asks one question at a time, and it takes about two minutes.' },
      { kind: 'new', text: 'Mornings: your creed, each goal, your first move, and a plan for whatever might stop you. Evenings: report every rep, say what got in the way, and pick tomorrow\u2019s first move.' },
      { kind: 'new', text: 'Next rep shows the one thing to do now. Drill it runs a 5, 15 or 25 minute timer.' },
      { kind: 'new', text: 'Tap the speaker in a check-in to hear the coach out loud.' },
      { kind: 'improved', text: 'A whole new look. Every goal, habit and screen has its own color and icon.' },
      { kind: 'new', text: 'Goals: milestones broken into chunks, a small daily step, main obstacles with a plan, what you\u2019ll give up, and the story of the day it\u2019s done.' },
      { kind: 'new', text: 'Bars turn green, yellow, orange or red by comparing your progress with the time used. You can set the color yourself.' },
      { kind: 'new', text: 'Filter goals by personal or business, area, and time frame, or search them.' },
      { kind: 'new', text: 'Notes: raw, dated notes you can put in the plan, leave unsorted, or archive.' },
      { kind: 'new', text: 'Score: key numbers, what changed, what keeps stopping you, and the 80/20 of where your effort went.' },
      { kind: 'new', text: 'A weekly review that asks what worked, what to cut, how to make it easier, and picks next week\u2019s three priorities.' },
      { kind: 'new', text: 'Checklists you can reuse, recovery time after long events, and Deep focus or Low focus tags.' },
      { kind: 'improved', text: 'Today\u2019s full list is now Drills. On a phone, Notes, Quests, Money, Plan and Hero are under More.' },
      { kind: 'action', text: 'Open Goals and fix any wording that doesn\u2019t sound like you.' }
    ]
  },
  {
    id: '2026-12-25.2',
    title: 'Your coach can call you',
    versions: 'app v4',
    items: [
      { kind: 'new', text: 'Alerts: turn on phone notifications, choose which ones you want, and set the time for each. Everything stays off until you turn it on.' },
      { kind: 'new', text: 'Six to choose from: morning check-in, evening report, first move, save the day, due dates and the Sunday review. They stay quiet when there\u2019s nothing to do.' },
      { kind: 'new', text: 'Tapping a notification opens straight into the check-in. You can hide your goals from the lock screen.' },
      { kind: 'new', text: 'I\u2019m stuck: tell the coach what\u2019s going on and he gets you moving with a short clock.' },
      { kind: 'new', text: 'Score shows your check-ins for the last 28 days.' },
      { kind: 'action', text: 'On iPhone, add Mission Control to your Home Screen and open it from there. Then go to More, Alerts, and turn it on.' }
    ]
  },
  {
    id: '2026-12-25.3',
    title: 'Your original notes, locked',
    versions: 'app v5',
    items: [
      { kind: 'new', text: 'Original notes, under Notes: every note word for word, newest first, with its date, time and source. Search the full text, or filter by goal, area, source and state.' },
      { kind: 'new', text: 'Originals are locked. Their words, dates and sources can\u2019t be changed or deleted. You can still put one in the plan or link it to a goal and area.' },
      { kind: 'new', text: 'Each goal lists the notes it came from, archived ones included. A goal or step made from a note keeps a link back to it.' },
      { kind: 'improved', text: 'Notes show their time and source, stay in time order, fold when they\u2019re long, and load past the newest 100.' },
      { kind: 'fixed', text: 'Notes with no goal no longer disappear when you filter by personal or business.' }
    ]
  },
  {
    id: '2026-12-25.4',
    title: 'Your coach reads your notes',
    versions: 'app v6',
    items: [
      { kind: 'new', text: 'Mornings: the coach quotes your latest note on a goal, word for word, and asks if it\u2019s still the plan. If the plan changed, he sends you to fix the goal.' },
      { kind: 'new', text: 'A loose note gets one question: make it a goal, a step, or leave it. Nothing changes until you tap.' },
      { kind: 'new', text: 'Evenings: up to three to-do lines from your own notes. Tap the ones you want on tomorrow\u2019s Top 4.' },
      { kind: 'improved', text: 'He never asks about a note twice, and skips one that Claude already brought up that day.' },
      { kind: 'new', text: 'The morning alert can say there\u2019s a question waiting. It names the day, never what you wrote.' }
    ]
  }
];
