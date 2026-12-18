create schema usk_private;
revoke all on schema usk_private from public,anon;
grant usage on schema usk_private to authenticated;
create table public.usk_groups (
 user_id uuid primary key references auth.users on delete cascade,
 cohort text not null check(length(cohort)<=50)
);
alter table public.usk_groups enable row level security;
revoke all on public.usk_groups from public,anon,authenticated;
grant select,insert,update on public.usk_groups to authenticated;
create policy manage_groups on public.usk_groups for all to authenticated
 using (exists(select from public.usk_admins where user_id=(select auth.uid())))
 with check (exists(select from public.usk_admins where user_id=(select auth.uid())));

create function usk_private.directory() returns table (
 member_id uuid, account text, verified boolean, is_admin boolean, cohort text
) language sql stable security definer set search_path='' as $$
 select u.id, left(split_part(u.email,'@',1),4)||'…@'||split_part(u.email,'@',2)||' · '||left(u.id::text,6),
 u.email_confirmed_at is not null, a.user_id is not null, coalesce(g.cohort,'')
 from auth.users u left join public.usk_admins a on a.user_id=u.id
 left join public.usk_groups g on g.user_id=u.id
 where exists(select from public.usk_admins where user_id=(select auth.uid()))
 and u.deleted_at is null and u.email is not null and not u.is_anonymous
 order by u.created_at,u.id
$$;
create function public.usk_directory() returns table (
 member_id uuid, account text, verified boolean, is_admin boolean, cohort text
) language sql stable security invoker set search_path='' as $$
 select * from usk_private.directory()
$$;
revoke execute on function usk_private.directory(),public.usk_directory() from public,anon;
grant execute on function usk_private.directory(),public.usk_directory() to authenticated;

create table public.usk_assignments (
 batch uuid not null,
 recipient uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 120),
 instructions text not null default '' check(length(instructions)<=3000),
 deadline date not null check(deadline between '1900-01-01' and '9999-12-31'),
 done boolean not null default false,
 created_at timestamptz not null default now(),
 primary key(batch,recipient)
);
create index usk_recipient_due on public.usk_assignments(recipient,deadline);
alter table public.usk_assignments enable row level security;
revoke all on public.usk_assignments from public,anon,authenticated;
grant select,delete on public.usk_assignments to authenticated;
grant insert(batch,recipient,title,instructions,deadline),update(done) on public.usk_assignments to authenticated;
create policy assignments_read on public.usk_assignments for select to authenticated
 using (recipient=(select auth.uid()) or exists(select from public.usk_admins where user_id=(select auth.uid())));
create policy assignments_send on public.usk_assignments for insert to authenticated
 with check (exists(select from public.usk_admins where user_id=(select auth.uid())));
create policy assignments_recall on public.usk_assignments for delete to authenticated
 using (exists(select from public.usk_admins where user_id=(select auth.uid())));
create policy assignments_check on public.usk_assignments for update to authenticated
 using (recipient=(select auth.uid())) with check (recipient=(select auth.uid()));
