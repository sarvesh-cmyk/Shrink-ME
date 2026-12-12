-- Private bucket for professional licence documents (Supabase Storage)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('licences', 'licences', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Files live at licences/<professional uuid>/<filename>
create policy "pro uploads own licence" on storage.objects for insert to authenticated
  with check (bucket_id = 'licences' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pro replaces own licence" on storage.objects for update to authenticated
  using (bucket_id = 'licences' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pro or admin reads licence" on storage.objects for select to authenticated
  using (bucket_id = 'licences'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
