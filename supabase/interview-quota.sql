-- Run in a dedicated Supabase project for this fork before enabling cloud AI.
create table if not exists public.interview_ai_quota (
  day date not null,
  member_id uuid not null,
  uses integer not null default 0,
  primary key (day, member_id)
);
alter table public.interview_ai_quota enable row level security;
revoke all on public.interview_ai_quota from public, anon, authenticated;
create or replace function public.reserve_interview_ai_request(member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'UTC')::date;
  total integer;
  personal integer;
begin
  if member_id is null then return false; end if;
  perform pg_advisory_xact_lock(84612);
  select coalesce(sum(q.uses), 0) into total from public.interview_ai_quota q where q.day = today;
  select coalesce(max(q.uses), 0) into personal from public.interview_ai_quota q where q.day = today and q.member_id = $1;
  if total >= 100 or personal >= 5 then return false; end if;
  insert into public.interview_ai_quota(day, member_id, uses) values (today, $1, 1)
  on conflict on constraint interview_ai_quota_pkey do update set uses = interview_ai_quota.uses + 1;
  return true;
end;
$$;
revoke all on function public.reserve_interview_ai_request(uuid) from public, anon, authenticated;
grant execute on function public.reserve_interview_ai_request(uuid) to service_role;
