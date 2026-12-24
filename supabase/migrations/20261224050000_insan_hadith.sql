-- Only public day/collection numbers. No user IDs or private editorial notes.
create table public.insan_hadith_days (
  day date primary key,
  number integer not null check (number in (5027,6021,6018,3559,6464,6116,3461))
);
alter table public.insan_hadith_days enable row level security;
revoke all on public.insan_hadith_days from public, anon, authenticated;
grant select on public.insan_hadith_days to anon, authenticated;
grant insert, update, delete on public.insan_hadith_days to authenticated;
create policy published_days on public.insan_hadith_days for select to anon, authenticated using (true);
create policy admin_schedule on public.insan_hadith_days for all to authenticated
using (exists(select 1 from public.usk_admins where user_id=(select auth.uid())))
with check (exists(select 1 from public.usk_admins where user_id=(select auth.uid())));
