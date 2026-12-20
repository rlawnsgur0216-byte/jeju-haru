-- 006: 휴대폰 알림(웹 푸시) 구독(2026-12-21 사용자 결정). 로그인 없이, 알림을 켠 기기만 저장한다.
-- 저장하는 것: 브라우저가 준 푸시 주소·암호화 키, 관심 행사·오일장의 "하루 전" 알림 목록(제목·날짜·링크). 위치·이름은 없다.
-- 표는 아무도 직접 읽고 쓰지 못한다(RLS 켜고 정책 없음). 아래 함수 세 개로만 다룬다.
--   push_save / push_remove : 앱 서버(/api/push)가 공개(publishable) 키로 부른다.
--   push_claim              : 매일 오전 Vercel 예약 작업(/api/push/cron)이 CRON_SECRET으로 부른다. 비밀값 자체는 DB에 두지 않고 sha256 값만 둔다.
-- Supabase 대시보드 > SQL Editor에서 005 다음에 한 번 실행한다. 여러 번 실행해도 같은 결과(idempotent).
-- 실행한 뒤 CRON_SECRET의 sha256 값을 private.push_config에 한 줄 넣는다(값은 채팅·저장소에 쓰지 않는다):
--   insert into private.push_config (id, token_sha256) values (1, '<sha256 hex>')
--   on conflict (id) do update set token_sha256 = excluded.token_sha256;

create schema if not exists private;
revoke all on schema private from anon, authenticated;

create table if not exists private.push_config (
  id int primary key check (id = 1),
  token_sha256 text not null check (token_sha256 ~ '^[0-9a-f]{64}
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  reminders jsonb not null default '[]'::jsonb,
  last_sent date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions drop constraint if exists push_endpoint_ok;
alter table public.push_subscriptions add constraint push_endpoint_ok check (endpoint ~ '^https://' and char_length(endpoint) <= 800);
alter table public.push_subscriptions drop constraint if exists push_keys_ok;
alter table public.push_subscriptions add constraint push_keys_ok check (char_length(p256dh) between 80 and 100 and char_length(auth) between 16 and 32);
alter table public.push_subscriptions drop constraint if exists push_reminders_ok;
alter table public.push_subscriptions add constraint push_reminders_ok check (jsonb_typeof(reminders) = 'array' and jsonb_array_length(reminders) <= 60 and pg_column_size(reminders) < 32000);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- 구독 저장(같은 주소면 알림 목록만 바꿈). 전체 구독이 너무 많아지면 막는다(도배 방지).
create or replace function public.push_save(p_endpoint text, p_p256dh text, p_auth text, p_reminders jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_subscriptions where endpoint = p_endpoint)
     and (select count(*) from public.push_subscriptions) >= 20000 then
    raise exception 'PUSH_FULL';
  end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, reminders)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_reminders, '[]'::jsonb))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, reminders = excluded.reminders, updated_at = now();
end $$;

create or replace function public.push_remove(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

-- 오늘 보낼 구독을 가져가며 "오늘 보냄"으로 표시한다(같은 날 두 번 보내지 않게). 비밀값이 맞아야 한다.
create or replace function public.push_claim(p_token text, p_day date)
returns table (endpoint text, p256dh text, auth text, reminders jsonb)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_token is null or encode(extensions.digest(p_token, 'sha256'), 'hex')
       is distinct from (select c.token_sha256 from private.push_config c where c.id = 1) then
    raise exception 'PUSH_FORBIDDEN';
  end if;
  return query
  update public.push_subscriptions s
     set last_sent = p_day
   where (s.last_sent is null or s.last_sent < p_day)
     and exists (select 1 from jsonb_array_elements(s.reminders) r where r->>'notify' = to_char(p_day, 'YYYY-MM-DD'))
  returning s.endpoint, s.p256dh, s.auth, s.reminders;
end $$;

revoke all on function public.push_save(text, text, text, jsonb) from public;
revoke all on function public.push_remove(text) from public;
revoke all on function public.push_claim(text, date) from public;
grant execute on function public.push_save(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.push_remove(text) to anon, authenticated;
grant execute on function public.push_claim(text, date) to anon;

-- 지난 알림은 저장해 둘 필요가 없다: 90일 넘게 안 바뀐 구독은 예약 작업이 지운다(push_claim과 같은 비밀값).
create or replace function public.push_prune(p_token text)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_token is null or encode(extensions.digest(p_token, 'sha256'), 'hex')
       is distinct from (select c.token_sha256 from private.push_config c where c.id = 1) then
    raise exception 'PUSH_FORBIDDEN';
  end if;
  delete from public.push_subscriptions where updated_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.push_prune(text) from public;
grant execute on function public.push_prune(text) to anon;
)
);
alter table private.push_config enable row level security;
revoke all on private.push_config from anon, authenticated;

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  reminders jsonb not null default '[]'::jsonb,
  last_sent date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions drop constraint if exists push_endpoint_ok;
alter table public.push_subscriptions add constraint push_endpoint_ok check (endpoint ~ '^https://' and char_length(endpoint) <= 800);
alter table public.push_subscriptions drop constraint if exists push_keys_ok;
alter table public.push_subscriptions add constraint push_keys_ok check (char_length(p256dh) between 80 and 100 and char_length(auth) between 16 and 32);
alter table public.push_subscriptions drop constraint if exists push_reminders_ok;
alter table public.push_subscriptions add constraint push_reminders_ok check (jsonb_typeof(reminders) = 'array' and jsonb_array_length(reminders) <= 60 and pg_column_size(reminders) < 32000);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- 구독 저장(같은 주소면 알림 목록만 바꿈). 전체 구독이 너무 많아지면 막는다(도배 방지).
create or replace function public.push_save(p_endpoint text, p_p256dh text, p_auth text, p_reminders jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_subscriptions where endpoint = p_endpoint)
     and (select count(*) from public.push_subscriptions) >= 20000 then
    raise exception 'PUSH_FULL';
  end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, reminders)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_reminders, '[]'::jsonb))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, reminders = excluded.reminders, updated_at = now();
end $$;

create or replace function public.push_remove(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

-- 오늘 보낼 구독을 가져가며 "오늘 보냄"으로 표시한다(같은 날 두 번 보내지 않게). 비밀값이 맞아야 한다.
create or replace function public.push_claim(p_token text, p_day date)
returns table (endpoint text, p256dh text, auth text, reminders jsonb)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_token is null or encode(extensions.digest(p_token, 'sha256'), 'hex')
       is distinct from (select c.token_sha256 from private.push_config c where c.id = 1) then
    raise exception 'PUSH_FORBIDDEN';
  end if;
  return query
  update public.push_subscriptions s
     set last_sent = p_day
   where (s.last_sent is null or s.last_sent < p_day)
     and exists (select 1 from jsonb_array_elements(s.reminders) r where r->>'notify' = to_char(p_day, 'YYYY-MM-DD'))
  returning s.endpoint, s.p256dh, s.auth, s.reminders;
end $$;

revoke all on function public.push_save(text, text, text, jsonb) from public;
revoke all on function public.push_remove(text) from public;
revoke all on function public.push_claim(text, date) from public;
grant execute on function public.push_save(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.push_remove(text) to anon, authenticated;
grant execute on function public.push_claim(text, date) to anon;

-- 지난 알림은 저장해 둘 필요가 없다: 90일 넘게 안 바뀐 구독은 예약 작업이 지운다(push_claim과 같은 비밀값).
create or replace function public.push_prune(p_token text)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_token is null or encode(extensions.digest(p_token, 'sha256'), 'hex')
       is distinct from (select c.token_sha256 from private.push_config c where c.id = 1) then
    raise exception 'PUSH_FORBIDDEN';
  end if;
  delete from public.push_subscriptions where updated_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.push_prune(text) from public;
grant execute on function public.push_prune(text) to anon;
