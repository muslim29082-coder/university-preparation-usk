create table public.usk_resources(
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 1 and 120),
 subject text not null check(length(trim(subject)) between 1 and 60),
 notes text not null check(length(notes)<=5000),
 url text not null check(url='' or (length(url)<=1500 and url ~ '^https://[^[:space:]]+$')),
 published boolean not null default false,
 created_at timestamptz not null default now(),
 check(trim(notes)<>'' or url<>'')
);
alter table public.usk_resources enable row level security;
revoke all on public.usk_resources from public,anon,authenticated;
grant select,insert,update,delete on public.usk_resources to authenticated;
create policy read_library on public.usk_resources for select to authenticated using(published);
create policy manage_library on public.usk_resources for all to authenticated
 using(exists(select from public.usk_admins where user_id=(select auth.uid())))
 with check(exists(select from public.usk_admins where user_id=(select auth.uid())));

create table public.usk_submissions(
 batch uuid not null, recipient uuid not null,
 primary key(batch,recipient),
 foreign key(batch,recipient) references public.usk_assignments(batch,recipient) on delete cascade,
 answer text not null check(length(answer)<=4000),
 url text not null check(url='' or (length(url)<=1500 and url ~ '^https://[^[:space:]]+$')),
 attachment text check(length(attachment)<=2796300 and attachment ~ '^data:(application/pdf|image/(jpeg|png|webp));base64,[a-zA-Z0-9+/]+=*$'),
 check(trim(answer)<>'' or url<>'' or attachment is not null),
 sent timestamptz not null default now(),
 state text not null default 'Submitted' check(state in ('Submitted','Revise','Reviewed')),
 score integer check(score between 0 and 100),
 feedback text not null default '' check(length(feedback)<=2500),
 revision integer not null default 1
);
alter table public.usk_submissions enable row level security;
revoke all on public.usk_submissions from public,anon,authenticated;
grant select,insert,update on public.usk_submissions to authenticated;
create policy submit_work on public.usk_submissions for insert to authenticated with check(recipient=(select auth.uid()));
create policy read_work on public.usk_submissions for select to authenticated using(
 recipient=(select auth.uid()) or exists(select from public.usk_admins where user_id=(select auth.uid())));
create policy update_work on public.usk_submissions for update to authenticated using(
 recipient=(select auth.uid()) or exists(select from public.usk_admins where user_id=(select auth.uid())));
create function usk_private.check_submission() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and (new.batch,new.recipient) is distinct from (old.batch,old.recipient) then raise exception 'Immutable recipient'; end if;
 if new.recipient=auth.uid() then
  if tg_op='UPDATE' and old.state<>'Revise' then raise exception 'Await review'; end if;
  new.sent:=now(); new.score:=null; new.feedback:=''; new.state:='Submitted';
 else
  if tg_op='INSERT' or new.state='Submitted' or (new.state='Revise' and trim(new.feedback)='') then raise exception 'Invalid review'; end if;
  new.answer:=old.answer; new.attachment:=old.attachment; new.url:=old.url; new.sent:=old.sent;
 end if;
 new.revision:=case when tg_op='INSERT' then 1 else old.revision+1 end;
 return new;
end $$;
create trigger guard_work before insert or update on public.usk_submissions for each row execute function usk_private.check_submission();
