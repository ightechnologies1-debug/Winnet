-- =====================================================================
-- WINNET.COM — storage buckets
--   media  : public images managed by staff (prizes, banners, blog)
--   claims : private identity documents for prize claims (owner + staff)
--   avatars: public profile pictures, users write their own folder
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('media', 'media', true), ('claims', 'claims', false), ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy media_public_read on storage.objects for select
  using (bucket_id = 'media');
create policy media_staff_write on storage.objects for insert
  with check (bucket_id = 'media' and public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]));
create policy media_staff_update on storage.objects for update
  using (bucket_id = 'media' and public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]));
create policy media_staff_delete on storage.objects for delete
  using (bucket_id = 'media' and public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]));

create policy claims_owner_write on storage.objects for insert
  with check (bucket_id = 'claims' and (storage.foldername(name))[1] = auth.uid()::text);
create policy claims_owner_read on storage.objects for select
  using (bucket_id = 'claims' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.has_role(array['support_manager', 'finance_manager']::public.app_role[])));

create policy avatars_public_read on storage.objects for select
  using (bucket_id = 'avatars');
create policy avatars_owner_write on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_owner_update on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
