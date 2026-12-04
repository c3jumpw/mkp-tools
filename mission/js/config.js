/**
 * =========================================================================
 * config.js — fixed settings and labels for Mission Control
 * =========================================================================
 * PURPOSE
 *   One place for the Supabase address, the game rules (XP, levels, ranks)
 *   and the labels every screen uses (stats, themes, buckets).
 *
 * ASSUMPTIONS
 *   - SUPABASE_KEY is the project's publishable key. It is public by design:
 *     row-level security on every mission_* table is what keeps data private.
 *   - No personal data lives in this file. The repo is public; the owner's
 *     plan, habits, quests and money live only in the database.
 *
 * VERSION HISTORY
 *   v1  2026-12-04  Initial version.
 * =========================================================================
 */

/** Supabase project "mkp-tools" (shared with PingPath, Circuit Book, My PD). */
export const SUPABASE_URL = 'https://gnhrdsndmjswkmcmoamr.supabase.co';
/** Publishable key: safe to ship. Never put a secret or service key here. */
export const SUPABASE_KEY = 'sb_publishable_4152AaKgN3Q_jrKcD-I4Tg_0_sUKNvr';

/** The 11 stats from the owner's "maximize your stats" list. k = stored code. */
export const STATS = [
  { k: 'int', n: 'Intelligence', h: 'Reading, learning, ideas captured' },
  { k: 'com', n: 'Communication', h: 'Outreach, Toastmasters, content' },
  { k: 'loo', n: 'Looks', h: 'Hair, teeth, nails, wardrobe, physique' },
  { k: 'hea', n: 'Health', h: 'Gym, knee, diet, sleep, staying sober' },
  { k: 'cfd', n: 'Confidence', h: 'Wins on the belt, speaking, showing up on camera' },
  { k: 'pun', n: 'Punctuality', h: 'Out on time, keeping time commitments' },
  { k: 'ski', n: 'Skills', h: 'Security+, selling, Claude Code, delivery' },
  { k: 'mon', n: 'Money', h: 'Debts, credit, tracking, savings' },
  { k: 'cns', n: 'Consistency', h: 'Routine kept, systems, weekly review' },
  { k: 'lov', n: 'Love', h: 'Relationships, bridges mended, family' },
  { k: 'rel', n: 'Religion', h: 'Prayer and faith practice' }
];

/** Quest themes. */
export const THEMES = [
  { k: 'rtn', n: 'Routine & Discipline' }, { k: 'mny', n: 'Money Foundation' },
  { k: 'inc', n: 'Income Engine' }, { k: 'lkh', n: 'Look & Health' },
  { k: 'car', n: 'Career & Skills' }, { k: 'brd', n: 'Brand & Content' },
  { k: 'net', n: 'Network & Associations' }, { k: 'gear', n: 'Home, Car & Gear' },
  { k: 'sys', n: 'Systems & Org' }
];

/** Quest phases. "done" is a view, not a stored phase (quests have a done flag). */
export const PHASES = [
  { k: 'now', n: 'Now', h: 'this month’s pool. Your Top 4 pulls from here' },
  { k: 'next', n: 'Next', h: 'queued behind Now' },
  { k: 'later', n: 'Later', h: 'not dropped, just not yet' },
  { k: 'done', n: 'Done', h: 'finished' }
];

/** Money buckets and how often a bill repeats. */
export const BUCKETS = { p: 'Personal', b: 'Business', s: 'Shared', u: 'Unsorted' };
export const FREQS = { m: 'Monthly', y: 'Yearly', w: 'Weekly', o: 'One-time' };

/** Monthly numbers the owner logs by hand (scoreboard lag measures). */
export const METRICS = [
  { k: 'credit_score', n: 'Credit score', unit: '' },
  { k: 'weight', n: 'Weight', unit: 'lbs' },
  { k: 'subs', n: 'Unywebs subscribers', unit: '' },
  { k: 'mrr', n: 'Monthly recurring income', unit: '$' }
];

/** XP rules. A floor earns FLOOR_SHARE of a habit's XP and still holds the day. */
export const XP = { top4: 20, step: 10, quest: 50, floorShare: 0.6 };
/** Level curves: level = 1 + floor(sqrt(xp / divisor)). */
export const LEVEL_DIV = { overall: 90, stat: 30 };
/** Rank names by overall level (inclusive lower bound). */
export const RANKS = [[1, 'Recruit'], [3, 'Operator'], [5, 'Closer'], [8, 'Executive'], [12, 'Principal'], [16, 'Magnate'], [20, 'Founder-class']];
/** A wave unlocks when this many of the last WAVE_WINDOW days were held. */
export const WAVE_NEED = 10;
export const WAVE_WINDOW = 14;

/** Lines from the owner's notes, rotated daily on Today. */
export const MOTTOS = [
  'Raise your floor. Raise your ceiling.', 'You can’t do more than 4 things a day.',
  'The universe rewards effort.', 'Always be creating.', 'Organization = consistency.',
  'Control what you can control.', 'Play offense.', 'Never miss twice.',
  'Take ownership of your situation.', 'Stop playing victim.'
];

/** Purchase gate: every queued item waits this many days unless settings say otherwise. */
export const DEFAULT_COOL_DAYS = 7;
/** Subscriber price used by the business-cost calculator until settings say otherwise. */
export const DEFAULT_SUB_PRICE = 300;
