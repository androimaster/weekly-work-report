create table public.wwr_members(
 id uuid primary key references auth.users on delete cascade,
 email text not null, display_name text not null, approved boolean default false not null, revoked_at timestamptz, blocked boolean not null default false, reapplied boolean not null default false);
create table public.wwr_reports(
 author uuid references public.wwr_members on delete cascade,
 monday date check(extract(isodow from monday)=1),
 current_work text not null, next_work text not null, updated_at timestamptz default now(),
 primary key(author,monday));
alter table public.wwr_members enable row level security;
alter table public.wwr_reports enable row level security;
revoke all on public.wwr_members,public.wwr_reports from anon,authenticated,public;
create function public.wwr_week(week_start date, approve_id uuid default null, work text default null, plan text default null, revoke_id uuid default null, member_action text default null, target_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 mail text;
 uname text;
 admin boolean;
 allowed boolean;
begin
 select u.email,coalesce(nullif(i.identity_data->>'full_name',''),split_part(u.email,'@',1))
 into mail,uname from auth.users u join auth.identities i on i.user_id=u.id
 where u.id=uid and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email)
 and i.identity_data->>'email_verified'='true' and u.email_confirmed_at is not null
 and (auth.jwt()->'amr') @> '[{"method":"oauth"}]'::jsonb;
 if mail is null then raise exception 'Google login required'; end if;
 admin:=lower(mail)='androimaster@gmail.com';
 insert into public.wwr_members as m(id,email,display_name,approved) values(uid,mail,uname,admin)
 on conflict(id) do update set email=excluded.email,display_name=excluded.display_name,
 approved=admin or (m.approved and not m.blocked and m.email=excluded.email) returning approved into allowed;
 if not allowed then
  if member_action='reapply' then
   update public.wwr_members set reapplied=true
   where id=uid and revoked_at is not null and not blocked and not reapplied;
  end if;
  return (select jsonb_build_object('pending',true,'blocked',blocked,'name',uname,'email',mail,
   'waiting',revoked_at is not null and not reapplied and not blocked,'reapplied',reapplied)
   from public.wwr_members where id=uid);
 end if;
 if approve_id is not null or revoke_id is not null or member_action is not null then
  if not admin then raise exception 'Forbidden'; end if;
  if num_nonnulls(approve_id,revoke_id,member_action)<>1 then raise exception 'Invalid action'; end if;
  if approve_id is not null then
   update public.wwr_members set approved=true,revoked_at=null,reapplied=false
    where id=approve_id and id<>uid and not approved and not blocked;
  elsif revoke_id is not null then
   update public.wwr_members set approved=false,revoked_at=now(),reapplied=false
    where id=revoke_id and id<>uid and approved;
  else
   update public.wwr_members set approved=false,revoked_at=now(),reapplied=false,blocked=(member_action='block')
    where id=target_id and id<>uid and (
     (member_action='reject' and not blocked and not approved and (revoked_at is null or reapplied))
     or (member_action='block' and not blocked) or (member_action='unblock' and blocked));
  end if;
  if not found then raise exception 'Invalid target or status'; end if;
 end if;
 if work is not null and plan is not null then
 if (work||plan) !~ '[^[:space:]]' then raise exception 'Empty'; end if;
 insert into public.wwr_reports values(uid,week_start,work,plan,now())
 on conflict(author,monday) do update set current_work=work,next_work=plan,updated_at=now();
 end if;
 return jsonb_build_object('me',uid,'admin',admin,
 'previous_plan',(select next_work from public.wwr_reports where author=uid and monday=week_start-7),
 'rows',(
 select jsonb_agg(jsonb_build_object('id',id,'name',display_name,'email',case when admin then email end,
 'approved',approved,'blocked',blocked,'reapplied',reapplied,'waiting',revoked_at is not null and not approved and not blocked and not reapplied,'work',current_work,'plan',next_work,'saved',updated_at) order by display_name,id)
 from public.wwr_members left join public.wwr_reports on author=id and monday=week_start
 where approved or admin));
end $$;
revoke execute on function public.wwr_week(date,uuid,text,text,uuid,text,uuid) from public,anon;
grant execute on function public.wwr_week(date,uuid,text,text,uuid,text,uuid) to authenticated;
