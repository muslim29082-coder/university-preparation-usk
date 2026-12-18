create table public.study_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default '' check (length(nickname)<=50),
  school text not null default '' check (length(school)<=120),
  faculty text not null default '' check (length(faculty)<=120),
  photo text not null default '' check (photo='' or (length(photo)<=100000 and photo like 'data:image/jpeg;base64,%'))
);
create table public.study_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 100),
  target date not null check(target between date '1900-01-01' and date '9999-12-31'),
  done boolean not null default false
);
create index study_milestones_by_user on public.study_milestones(user_id,target,id);
alter table public.study_profiles enable row level security;
revoke all on public.study_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.study_profiles to authenticated;
create policy own_rows on public.study_profiles for all to authenticated
  using ((select auth.uid())=user_id)
  with check ((select auth.uid())=user_id);
alter table public.study_milestones enable row level security;
revoke all on public.study_milestones from public, anon, authenticated;
grant select, insert, update, delete on public.study_milestones to authenticated;
create policy own_rows on public.study_milestones for all to authenticated
  using ((select auth.uid())=user_id)
  with check ((select auth.uid())=user_id);
