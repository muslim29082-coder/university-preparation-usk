create function usk_private.test_push() returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 if exists(select from public.usk_devices where owner_id=auth.uid()) and not exists(select from public.usk_alerts where owner_id=auth.uid() and kind='Test' and created_at>now()-interval '1 minute') then
 insert into public.usk_alerts(owner_id,kind,title,source) values(auth.uid(),'Test','USK push notification test',gen_random_uuid());
 end if;
end $$;
create function public.usk_test_push() returns void language sql security invoker set search_path='' as $$select usk_private.test_push()$$;
revoke all on function usk_private.test_push(),public.usk_test_push() from public,anon;
grant execute on function usk_private.test_push(),public.usk_test_push() to authenticated;
