-- Supabase performance advisor fixes (2026-12-21).
--
-- 1) auth_rls_initplan: the "own rows" policies called auth.uid() for every row.
--    Wrapping it in a scalar subquery lets Postgres evaluate it once per statement
--    (https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan).
--    Who can see which rows does not change.
-- 2) unindexed_foreign_keys: buildings.user_id references auth.users without an index.
--
-- Apply in Supabase Dashboard → SQL Editor (same as the earlier migrations).

drop policy if exists "own rows" on public.readings;
create policy "own rows"
  on public.readings
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "own rows" on public.buildings;
create policy "own rows"
  on public.buildings
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create index if not exists buildings_user_id_idx on public.buildings (user_id);
