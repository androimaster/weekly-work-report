create extension if not exists pg_net;
create table public.wwr_notifications (
 applicant uuid primary key references public.wwr_members(id) on delete cascade,
 created_at timestamptz not null default now(),
 request_id bigint
);
alter table public.wwr_notifications enable row level security;
revoke all on public.wwr_notifications from public,anon,authenticated;

create function public.wwr_notify_pending() returns void
language plpgsql security definer set search_path='' as $$
declare
 endpoint text;
 item record;
 request bigint;
begin
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='wwr_formspree_endpoint';
 if endpoint is null or endpoint !~ '^https://formspree[.]io/f/[a-zA-Z0-9_-]+$' then return; end if;
 for item in select n.applicant,m.email from public.wwr_notifications n
 join public.wwr_members m on m.id=n.applicant
 where not m.approved and n.request_id is null for update of n skip locked loop
 select net.http_post(url:=endpoint, body:=jsonb_build_object(
 'subject','[주간업무 보고] 가입 승인 요청',
 'applicant',item.email,
 'message','관리자 페이지에서 가입 신청을 확인해 주세요. https://androimaster.github.io/weekly-work-report/'
 ), timeout_milliseconds:=10000) into request;
 update public.wwr_notifications set request_id=request where applicant=item.applicant;
 end loop;
end $$;
revoke execute on function public.wwr_notify_pending() from public,anon,authenticated;

create function public.wwr_signup_notice() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 insert into public.wwr_notifications(applicant) values(new.id);
 begin
 perform public.wwr_notify_pending();
 exception when others then raise warning 'Weekly notification dispatch failed: %',SQLSTATE;
 end;
 return new;
end $$;
revoke execute on function public.wwr_signup_notice() from public,anon,authenticated;
create trigger wwr_signup after insert on public.wwr_members
for each row when (not new.approved) execute function public.wwr_signup_notice();
