create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create table public.usk_push_config(
 id int primary key check(id=1),
 token text not null default gen_random_uuid()::text||gen_random_uuid()::text,
 keys jsonb
);
insert into public.usk_push_config(id) values(1);
create table public.usk_devices(
 endpoint text primary key check(length(endpoint)<=1500),
 owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 keys jsonb not null check(length(keys::text)<500 and keys ?& array['p256dh','auth'])
);
create index usk_devices_owner on public.usk_devices(owner_id);
create table public.usk_alerts(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 kind text not null,
 title text not null,
 source uuid not null,
 created_at timestamptz not null default now(),
 seen boolean not null default false
);
create index usk_inbox on public.usk_alerts(owner_id,created_at desc);
create unique index usk_due_once on public.usk_alerts(source,owner_id) where kind='Due tomorrow';
create table public.usk_outbox(
 id uuid primary key default gen_random_uuid(),
 alert uuid references public.usk_alerts on delete cascade,
 endpoint text references public.usk_devices on delete cascade,
 attempts int not null default 0,
 retry timestamptz not null default now()
);
create index usk_queue on public.usk_outbox(retry);
create index usk_queue_event on public.usk_outbox(alert);
create index usk_queue_device on public.usk_outbox(endpoint);
alter table public.usk_push_config enable row level security;
alter table public.usk_devices enable row level security;
alter table public.usk_alerts enable row level security;
alter table public.usk_outbox enable row level security;
revoke all on public.usk_push_config,public.usk_devices,public.usk_alerts,public.usk_outbox from public,anon,authenticated;
grant all on public.usk_push_config,public.usk_devices,public.usk_alerts,public.usk_outbox to service_role;
grant select,update(seen) on public.usk_alerts to authenticated;
grant select,delete,insert(endpoint,keys) on public.usk_devices to authenticated;
create policy my_alerts on public.usk_alerts for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy my_devices on public.usk_devices for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create function usk_private.push_key() returns text language sql stable security definer set search_path='' as $$select keys->>'publicKey' from public.usk_push_config where id=1$$;
create function public.usk_push_key() returns text language sql stable security invoker set search_path='' as $$select usk_private.push_key()$$;
revoke all on function usk_private.push_key(),public.usk_push_key() from public,anon;
grant execute on function usk_private.push_key(),public.usk_push_key() to authenticated;

create function usk_private.enqueue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.usk_outbox(alert,endpoint) select new.id,endpoint from public.usk_devices where owner_id=new.owner_id;
 return new;
end $$;
create trigger queue_alert after insert on public.usk_alerts for each row execute function usk_private.enqueue();
create function usk_private.notify() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='usk_notices' then
  if tg_op='DELETE' or not new.published then
   delete from public.usk_alerts where source=old.id and kind='Announcement';
  elsif tg_op='INSERT' or not old.published then
   insert into public.usk_alerts(owner_id,kind,title,source)
    select id,'Announcement',new.title,new.id from auth.users where email_confirmed_at is not null and deleted_at is null;
  else
   update public.usk_alerts set title=new.title where source=new.id and kind='Announcement';
  end if;
 elsif tg_table_name='usk_assignments' then
  if tg_op='DELETE' then
   delete from public.usk_alerts where source=old.batch and owner_id=old.recipient and kind<>'Announcement';
  else
   insert into public.usk_alerts(owner_id,kind,title,source) values(new.recipient,'New assignment',new.title,new.batch);
  end if;
 elsif new.state in ('Reviewed','Revise') then
  insert into public.usk_alerts(owner_id,kind,title,source)
   select new.recipient,case new.state when 'Reviewed' then 'Work reviewed' else 'Revision requested' end,title,new.batch
   from public.usk_assignments where batch=new.batch and recipient=new.recipient;
 end if;
 return null;
end $$;
create trigger alert_notice after insert or update or delete on public.usk_notices for each row execute function usk_private.notify();
create trigger alert_task after insert or delete on public.usk_assignments for each row execute function usk_private.notify();
create trigger alert_review after update on public.usk_submissions for each row execute function usk_private.notify();
create function usk_private.dispatch() returns bigint language plpgsql security definer set search_path='' as $$
declare request_id bigint;
begin
 select net.http_post(url:='https://dusskjshimkqqoexgyim.supabase.co/functions/v1/usk-push',
 headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',token),
 body:='{}'::jsonb,timeout_milliseconds:=25000) into request_id from public.usk_push_config where id=1;
 return request_id;
end $$;
revoke all on function usk_private.dispatch(),usk_private.enqueue(),usk_private.notify() from public,anon,authenticated;
select cron.schedule('usk-push','* * * * *',$job$
 select usk_private.dispatch() where exists(select from public.usk_outbox where retry<=now() and attempts<5);
$job$);
select cron.schedule('usk-reminders','0 1 * * *',$job$
 insert into public.usk_alerts(owner_id,kind,title,source)
 select a.recipient,'Due tomorrow',a.title,a.batch from public.usk_assignments a
 where a.deadline=(now() at time zone 'Asia/Bangkok')::date+1 and not a.done
 and not exists(select from public.usk_submissions s where s.batch=a.batch and s.recipient=a.recipient and s.state<>'Revise')
 on conflict do nothing;
 delete from public.usk_alerts where created_at<now()-interval '60 days';
 delete from public.usk_outbox where attempts>=5;
$job$);
