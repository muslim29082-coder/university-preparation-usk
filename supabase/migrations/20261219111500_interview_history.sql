insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('usk-interviews','usk-interviews',false,26214400,
array['video/mp4','video/webm','audio/mp4','audio/webm','audio/ogg']);

create policy "Read own interview clips" on storage.objects
for select to authenticated using (
  bucket_id = 'usk-interviews' and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Save own interview clips" on storage.objects
for insert to authenticated with check (
  bucket_id = 'usk-interviews' and (storage.foldername(name))[1] = (select auth.uid())::text
  and array_length(storage.foldername(name),1) = 1
  and storage.filename(name) ~ '^[0-9]{13}_[0-9a-f-]{36}_[0-9]{1,3}_[av]_[a-zA-Z0-9_-]+\.(mp4|webm|m4a|ogg)$'
);

create policy "Delete own interview clips" on storage.objects
for delete to authenticated using (
  bucket_id = 'usk-interviews' and (storage.foldername(name))[1] = (select auth.uid())::text
);

