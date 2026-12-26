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
 *   v2  2026-12-25  Goal areas, horizons, status colors, note states, two
 *                   more numbers to log, XP for goal work. Colors and icons
 *                   per area, stat and screen; reasons for a miss.
 *   v3  2026-12-25  Alerts screen look; answers for I'm stuck.
 *   v4  2026-12-25  Note sources and the home time zone.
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
  { k: 'hea', n: 'Health', h: 'Training, food, sleep, recovery' },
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
  { k: 'mrr', n: 'Monthly recurring income', unit: '$' },
  { k: 'practice', n: 'Security+ practice score', unit: '%' },
  { k: 'contacts', n: 'Leads contacted this week', unit: '' }
];

/**
 * Identity color and icon per life area. Colors are CSS classes (c-<name>)
 * and stay away from green, yellow, orange and red, which mean status.
 */
export const AREA_LOOK = {
  finance: { icon: 'wallet', color: 'finance' }, career: { icon: 'graduation-cap', color: 'career' }, business: { icon: 'handshake', color: 'business' },
  health: { icon: 'dumbbell', color: 'health' }, looks: { icon: 'sparkles', color: 'looks' }, spiritual: { icon: 'moon-star', color: 'spiritual' },
  social: { icon: 'users', color: 'social' }, mind: { icon: 'brain', color: 'mind' }, home: { icon: 'house', color: 'home' }
};
/** The same for the 11 stats, so habits match the area they feed. */
export const STAT_LOOK = {
  int: { icon: 'brain', color: 'mind' }, com: { icon: 'megaphone', color: 'business' }, loo: { icon: 'sparkles', color: 'looks' }, hea: { icon: 'dumbbell', color: 'health' },
  cfd: { icon: 'star', color: 'looks' }, pun: { icon: 'alarm-clock', color: 'career' }, ski: { icon: 'graduation-cap', color: 'career' }, mon: { icon: 'wallet', color: 'finance' },
  cns: { icon: 'repeat', color: 'mind' }, lov: { icon: 'heart', color: 'social' }, rel: { icon: 'moon-star', color: 'spiritual' }
};
/** The same for quest themes and money buckets. */
export const THEME_LOOK = {
  rtn: { icon: 'repeat', color: 'mind' }, mny: { icon: 'wallet', color: 'finance' }, inc: { icon: 'handshake', color: 'business' }, lkh: { icon: 'dumbbell', color: 'health' },
  car: { icon: 'graduation-cap', color: 'career' }, brd: { icon: 'megaphone', color: 'looks' }, net: { icon: 'users', color: 'social' }, gear: { icon: 'house', color: 'home' }, sys: { icon: 'list-checks', color: 'score' }
};
export const BUCKET_LOOK = { p: { icon: 'user-round', color: 'career' }, b: { icon: 'briefcase', color: 'business' }, s: { icon: 'users', color: 'mind' }, u: { icon: 'inbox', color: 'ink' } };
/** Icon, page color and the coach's one-liner per screen. */
export const TAB_LOOK = {
  today: { icon: 'whistle', color: 'coach' }, drills: { icon: 'traffic-cone', color: 'health', say: 'Everything on the floor today. Start anywhere.' },
  goals: { icon: 'target', color: 'business', say: 'Look at these every day.' }, world: { icon: 'trophy', color: 'score', say: 'The scoreboard keeps us honest.' },
  notes: { icon: 'inbox', color: 'mind', say: 'Empty your head here. Then put it in play.' }, quests: { icon: 'swords', color: 'looks', say: 'The bigger jobs. Pull one at a time.' },
  money: { icon: 'wallet', color: 'finance', say: 'Look at it for ten minutes. Then stop.' }, plan: { icon: 'map', color: 'spiritual', say: 'Where all of this is going.' },
  alerts: { icon: 'bell-ring', color: 'spiritual', say: 'I call. You answer.' },
  hero: { icon: 'zap', color: 'ink', say: 'What the work has built so far.' }
};
/** Reasons for a miss, and the coach's answer to each. */
export const WHYS = [
  { k: 'tired', n: 'Too tired', icon: 'bed', say: 'Then we fix the night, not the morning.', fix: 'Lights out 30 minutes earlier tonight. Tomorrow, hit the floor first, then decide if there’s more in you.' },
  { k: 'time', n: 'Ran out of time', icon: 'clock', say: 'Late in the day is where good plans die.', fix: 'Do the most important one before 9 am tomorrow. Nothing else gets that slot.' },
  { k: 'forgot', n: 'Forgot', icon: 'repeat', say: 'It needs a trigger.', fix: 'Tie it to something you already do every day, right before or right after.' },
  { k: 'phone', n: 'Phone', icon: 'smartphone', say: 'You won’t out-willpower a phone. Move it.', fix: 'Tonight it charges in another room.' },
  { k: 'work', n: 'Other work took over', icon: 'briefcase', say: 'Somebody else ran your day.', fix: 'Tomorrow your first move happens before you open a single message.' },
  { k: 'mood', n: 'Didn’t feel like it', icon: 'cloud-lightning', say: 'You don’t have to feel like it.', fix: 'Start for two minutes. Then you’re allowed to stop.' },
  { k: 'life', n: 'Something real came up', icon: 'heart', say: 'That happens. No lecture.', fix: 'Take care of it. Tomorrow we hit the floors and we’re back.' }
];

/** What "I'm stuck" offers, and the coach's answer to each. mins 0 means no clock; own = drill name when it isn't a rep. */
export const STUCK = [
  { k: 'over', n: 'Too much at once', icon: 'list-checks', say: 'Then we shrink it.', fix: 'One thing. Two minutes. Forget the rest of the list.', mins: 2 },
  { k: 'mood', n: 'I don\u2019t feel like it', icon: 'cloud-lightning', say: 'You don\u2019t have to feel like it.', fix: 'Start for two minutes. Then you\u2019re allowed to stop.', mins: 2 },
  { k: 'tired', n: 'I\u2019m tired', icon: 'bed', say: 'Then we do the small version.', fix: 'Hit the floor, not the full thing. Then rest on purpose.', mins: 5 },
  { k: 'phone', n: 'I\u2019m scrolling', icon: 'smartphone', say: 'Good catch.', fix: 'Start the clock, then put the phone face down across the room.', mins: 10 },
  { k: 'urge', n: 'Fighting an urge', icon: 'waves', say: 'Opening this was the right move.', fix: 'Urges peak, then they pass. Change rooms, drink some water, call someone you trust. I\u2019ll stay on the clock with you.', mins: 10, own: 'Ride it out' },
  { k: 'rough', n: 'I\u2019m having a rough day', icon: 'heart', say: 'I hear you. The board can wait.', fix: 'Floors only today, or nothing at all. Talk to someone who knows you. If it\u2019s heavier than a rough day, call or text 988, any time.', mins: 0 }
];

/** Life areas for goals and notes. */
export const AREAS = [
  { k: 'finance', n: 'Finance' }, { k: 'career', n: 'Career' }, { k: 'business', n: 'Business' },
  { k: 'health', n: 'Health' }, { k: 'looks', n: 'Looks' }, { k: 'spiritual', n: 'Spiritual' },
  { k: 'social', n: 'Social' }, { k: 'mind', n: 'Mind & habits' }, { k: 'home', n: 'Home & gear' }
];
/** Who a goal belongs to: personal (MKP) or the company (MKC). */
export const SPACES = [{ k: 'MKP', n: 'MKP personal' }, { k: 'MKC', n: 'MKC business' }];
/** How far out a goal is. */
export const HORIZONS = [{ k: '3m', n: 'Next 3 months' }, { k: '1y', n: 'This year' }, { k: '3y', n: 'Next 3 years' }];
/** Where a goal stands in the pipeline. */
export const GSTATUS = [{ k: 'active', n: 'Big goals' }, { k: 'upcoming', n: 'Upcoming' }, { k: 'new', n: 'New' }, { k: 'done', n: 'Done' }, { k: 'dropped', n: 'Dropped' }];
/** Status colors, best to worst. The label always shows with the color. */
export const HEALTH = [{ k: 'green', n: 'On track' }, { k: 'yellow', n: 'Slipping' }, { k: 'orange', n: 'At risk' }, { k: 'red', n: 'Off track' }];
/** Where a note came from. Must match the check on mission_notes.source. */
export const NSOURCES = [
  { k: 'duet', n: 'Duet', icon: 'message-circle', color: 'career' }, { k: 'claude_chat', n: 'Claude chat', icon: 'sparkles', color: 'business' },
  { k: 'dayforge', n: 'DayForge', icon: 'calendar-check', color: 'score' }, { k: 'notion', n: 'Notion', icon: 'sticky-note', color: 'home' }, { k: 'app', n: 'Mission Control', icon: 'smartphone', color: 'coach' }
];
/** The zone note times are shown in, so a time always matches its day. */
export const HOME_TZ = 'America/New_York';
/** States of a raw note. */
export const NSTATES = [{ k: 'unsorted', n: 'Unsorted' }, { k: 'in_plan', n: 'In the plan' }, { k: 'archived', n: 'Archived' }];
/** Big goals beyond this many dilute focus; the app warns but does not block. */
export const MAX_ACTIVE = 4;

/** XP rules. A floor earns FLOOR_SHARE of a habit's XP and still holds the day. */
export const XP = { top4: 20, step: 10, quest: 50, floorShare: 0.6, action: 10, read: 5, milestone: 25, goal: 150 };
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
