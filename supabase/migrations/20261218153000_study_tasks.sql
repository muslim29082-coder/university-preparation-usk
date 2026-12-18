begin;
create table public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 160),
  category text not null check (category in ('English','Biology','Chemistry','Interview','Bahasa Indonesia')),
  due_at timestamptz not null,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index study_tasks_owner_due on public.study_tasks(user_id, due_at, id);
alter table public.study_tasks enable row level security;
revoke all on public.study_tasks from public, anon, authenticated;
grant select, delete, insert(title,category,due_at,user_id),
  update(title,category,due_at,completed) on public.study_tasks to authenticated;
create policy own_study_tasks on public.study_tasks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
commit;
