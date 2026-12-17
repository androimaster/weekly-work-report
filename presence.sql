create function public.wwr_can_join() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.wwr_members m
 join auth.users u on u.id=m.id
 join auth.identities i on i.user_id=m.id and i.provider='google'
 where m.id=auth.uid() and m.approved and m.email=u.email
 and lower(i.identity_data->>'email')=lower(m.email)
 and i.identity_data->>'email_verified'='true'
 and (auth.jwt()->'amr') @> '[{"method":"oauth"}]'::jsonb)
$$;
create function public.wwr_profiles() returns table(id uuid,name text,photo text)
language sql stable security definer set search_path='' as $$
 select distinct on(m.id) m.id,m.display_name,i.identity_data->>'picture'
 from public.wwr_members m join auth.identities i on i.user_id=m.id and i.provider='google'
 where m.approved and (select public.wwr_can_join())
 and lower(i.identity_data->>'email')=lower(m.email)
$$;
revoke all on function public.wwr_can_join(), public.wwr_profiles() from public,anon;
grant execute on function public.wwr_can_join(), public.wwr_profiles() to authenticated;

create policy wwr_presence_read on realtime.messages for select to authenticated
using (extension='presence' and realtime.topic()='wwr-online' and (select public.wwr_can_join()));
create policy wwr_presence_write on realtime.messages for insert to authenticated
with check (extension='presence' and realtime.topic()='wwr-online' and (select public.wwr_can_join()));
