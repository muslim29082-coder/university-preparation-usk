create table public.usk_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.usk_admins enable row level security;
revoke all on public.usk_admins from public, anon, authenticated;
grant select on public.usk_admins to authenticated;
create policy check_own_role on public.usk_admins for select to authenticated
  using (user_id = (select auth.uid()));

create table public.usk_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null default '' check (length(body)<=4000),
  event_date date check (event_date between '1900-01-01' and '9999-12-31'),
  link text not null default '' check (link='' or (length(link)<=1500 and link ~ '^https://[^[:space:]]+$')),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.usk_notices enable row level security;
revoke all on public.usk_notices from public, anon, authenticated;
grant select, delete on public.usk_notices to authenticated;
grant insert(title,body,event_date,link,published), update(title,body,event_date,link,published) on public.usk_notices to authenticated;
create policy members_read on public.usk_notices for select to authenticated using (published);
create policy editorial_access on public.usk_notices for all to authenticated
  using (exists(select 1 from public.usk_admins where user_id=(select auth.uid())))
  with check (exists(select 1 from public.usk_admins where user_id=(select auth.uid())));
