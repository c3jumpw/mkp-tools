-- 003_vault_figures.sql — a figure on each Vault entry (My PD).
--
-- PURPOSE
--   Adds a nullable "figure" column (jsonb) to the three Vault tables. It holds one figure as
--   the relay's figure.js validates it: { type: table|flow|tree|map, title, caption?, ... }.
--   The app draws it; nothing in it is markup.
--
-- NOTES
--   - Re-runnable. Additive only: existing rows keep working with figure = null.
--   - These tables are reached only through the relay (service key); no policies change.
--
-- VERSION HISTORY
--   v1  2026-12-08  First version.

alter table public.pdl_vocabulary add column if not exists figure jsonb;
alter table public.pdl_topics     add column if not exists figure jsonb;
alter table public.pdl_ideas      add column if not exists figure jsonb;

comment on column public.pdl_vocabulary.figure is 'One drawable figure (My PD relay figure.js): table, flow, tree or map.';
comment on column public.pdl_topics.figure     is 'One drawable figure (My PD relay figure.js): table, flow, tree or map.';
comment on column public.pdl_ideas.figure      is 'One drawable figure (My PD relay figure.js): table, flow, tree or map.';
