-- 001_study_buddy.sql — My PD Study Buddy tables and views (Supabase project mkp-tools).
-- Applied 2026-12-07 as migration "pdl_study_buddy_v1". Re-runnable.
-- Private course content, question bank and quiz history. Only the pdl-relay Worker reads and
-- writes these, with the service key: RLS is on with no policies, and the anon/authenticated
-- roles get no grants at all (course transcripts stay private).

create table if not exists public.pdl_study_courses (
  id           text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  schema       text not null default 'mypd.course/v1',
  title        text not null,
  provider     text,
  course_url   text,
  language     text,
  scope        jsonb,
  notes        jsonb,
  certification jsonb,                 -- exam, domains with weights and objectives
  stats        jsonb,
  sections     jsonb not null,         -- sections with lecture metadata, no transcripts
  exam_date    date,
  target_pct   int not null default 85 check (target_pct between 50 and 100),
  extracted_on date,
  imported_at  timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.pdl_study_lectures (
  course_id         text not null references public.pdl_study_courses(id) on delete cascade,
  number            int  not null,
  section           int  not null,
  kind              text not null default 'lecture',
  title             text not null,
  objective         text,
  domain            text,
  udemy_id          text,
  url               text,
  duration_min      numeric,
  transcript_status text not null default 'ok' check (transcript_status in ('ok','missing')),
  transcript        text,
  primary key (course_id, number)
);

create table if not exists public.pdl_study_questions (
  id           uuid primary key default gen_random_uuid(),
  course_id    text not null references public.pdl_study_courses(id) on delete cascade,
  section      int  not null,
  lecture      int  not null,
  objective    text,
  domain       text,
  type         text not null check (type in ('single','multi','truefalse','scenario','fill','matching','ordering')),
  difficulty   text not null check (difficulty in ('easy','medium','hard')),
  body         jsonb not null,
  explanation  text,
  source_quote text,
  stem_hash    text not null,
  status       text not null default 'active' check (status in ('active','flagged','retired')),
  origin       text not null default 'generated' check (origin in ('generated','regenerated','edited','starter')),
  parent_id    uuid references public.pdl_study_questions(id),
  model        text,
  created_at   timestamptz not null default now(),
  unique (course_id, stem_hash)
);
create index if not exists pdl_study_questions_course_lecture on public.pdl_study_questions (course_id, lecture);

create table if not exists public.pdl_study_quizzes (
  id           uuid primary key default gen_random_uuid(),
  course_id    text not null references public.pdl_study_courses(id) on delete cascade,
  title        text,
  origin       text not null default 'builder',
  config       jsonb not null,
  question_ids uuid[] not null,
  seed         bigint not null,
  created_at   timestamptz not null default now()
);

create table if not exists public.pdl_study_attempts (
  id           uuid primary key default gen_random_uuid(),
  quiz_id      uuid not null references public.pdl_study_quizzes(id) on delete cascade,
  course_id    text not null references public.pdl_study_courses(id) on delete cascade,
  mode         text not null check (mode in ('practice','exam','flashcards')),
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  duration_sec int,
  correct      int,
  total        int,
  score_pct    numeric(5,2),
  breakdown    jsonb
);
create index if not exists pdl_study_attempts_course_started on public.pdl_study_attempts (course_id, started_at desc);

create table if not exists public.pdl_study_answers (
  id          uuid primary key default gen_random_uuid(),
  attempt_id  uuid not null references public.pdl_study_attempts(id) on delete cascade,
  question_id uuid not null references public.pdl_study_questions(id),
  position    int  not null,
  shown_order jsonb,
  response    jsonb,
  is_correct  boolean not null,
  partial     numeric(4,3),
  time_sec    int,
  flagged     boolean not null default false,
  confidence  text check (confidence in ('sure','unsure','guess')),
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);
create index if not exists pdl_study_answers_question on public.pdl_study_answers (question_id);
create index if not exists pdl_study_answers_answered on public.pdl_study_answers (answered_at desc);

-- One row per answer with its question's subject fields (security_invoker: no RLS bypass).
create or replace view public.pdl_study_answer_facts with (security_invoker = true) as
  select a.id, a.attempt_id, a.question_id, a.is_correct, a.partial, a.time_sec, a.confidence,
         a.answered_at, q.course_id, q.section, q.lecture, q.objective, q.domain, q.type, t.mode
    from public.pdl_study_answers a
    join public.pdl_study_questions q on q.id = a.question_id
    join public.pdl_study_attempts t on t.id = a.attempt_id;

-- Per-question numbers for the bank and for picking questions.
create or replace view public.pdl_study_question_stats with (security_invoker = true) as
  select q.id as question_id, q.course_id, q.lecture,
         count(a.id)::int as times_answered,
         count(a.id) filter (where a.is_correct)::int as times_correct,
         max(a.answered_at) as last_seen,
         max(a.answered_at) filter (where not a.is_correct) as last_missed
    from public.pdl_study_questions q
    left join public.pdl_study_answers a on a.question_id = q.id
   group by q.id, q.course_id, q.lecture;

alter table public.pdl_study_courses   enable row level security;
alter table public.pdl_study_lectures  enable row level security;
alter table public.pdl_study_questions enable row level security;
alter table public.pdl_study_quizzes   enable row level security;
alter table public.pdl_study_attempts  enable row level security;
alter table public.pdl_study_answers   enable row level security;

revoke all on public.pdl_study_courses, public.pdl_study_lectures, public.pdl_study_questions,
              public.pdl_study_quizzes, public.pdl_study_attempts, public.pdl_study_answers,
              public.pdl_study_answer_facts, public.pdl_study_question_stats
  from anon, authenticated;
