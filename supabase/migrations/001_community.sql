-- 제주 하루 커뮤니티(다녀온 곳 추천) — 표와 보안 규칙
-- 적용: Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전하게(if not exists / or replace) 썼다.
-- 원칙(docs/community-design.md): 위치·좌표·카카오 장소 ID는 저장하지 않는다. 이메일·전화번호는 따로 저장하지 않는다.

-- 1) 닉네임(로그인 계정마다 하나)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  created_at timestamptz not null default now()
);

-- 2) 추천 글
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 300),
  tag_type text not null check (tag_type in ('event', 'market', 'place')),
  tag_ref text check (tag_ref is null or char_length(tag_ref) <= 40),      -- 행사 번호(contentid) 또는 장터 id, 장소는 비움
  tag_name text not null check (char_length(btrim(tag_name)) between 1 and 40),
  visited_on date,
  hidden boolean not null default false,                                    -- 신고 3건이면 자동으로 숨김
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_tag_idx on public.posts (tag_type, tag_ref);
create index if not exists posts_user_idx on public.posts (user_id, created_at desc);

-- 3) 신고(한 사람이 한 글에 한 번)
create table if not exists public.reports (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('spam', 'abuse', 'privacy', 'false', 'etc')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.reports enable row level security;

-- 로그인하면 닉네임 자동 생성(카카오 닉네임, 없으면 '제주 손님')
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nick text;
begin
  nick := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'nickname'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'preferred_username'), ''),
    '제주 손님');
  insert into public.profiles (id, nickname) values (new.id, left(nick, 20)) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 글 쓰기 제한: 하루 20개, 하루 안에 같은 글 반복 금지
create or replace function public.posts_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.posts where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'RATE_LIMIT' using hint = '하루에 20개까지 쓸 수 있어요.';
  end if;
  if exists (select 1 from public.posts where user_id = new.user_id and btrim(body) = btrim(new.body)
             and created_at > now() - interval '1 day') then
    raise exception 'DUPLICATE' using hint = '같은 글을 이미 올렸어요.';
  end if;
  return new;
end $$;
drop trigger if exists posts_guard on public.posts;
create trigger posts_guard before insert on public.posts for each row execute function public.posts_guard();

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before update on public.posts for each row execute function public.touch_updated_at();

-- 신고 3건이면 숨김
create or replace function public.reports_autohide() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports where post_id = new.post_id) >= 3 then
    update public.posts set hidden = true where id = new.post_id;
  end if;
  return new;
end $$;
drop trigger if exists reports_autohide on public.reports;
create trigger reports_autohide after insert on public.reports for each row execute function public.reports_autohide();

-- 탈퇴: 내 계정을 지우면 닉네임·글·신고가 함께 지워진다(on delete cascade)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 행 단위 규칙(RLS)
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to anon, authenticated using (true);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts for select to anon, authenticated
  using (hidden = false or user_id = (select auth.uid()));
drop policy if exists "posts insert own" on public.posts;
create policy "posts insert own" on public.posts for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "posts update own" on public.posts;
create policy "posts update own" on public.posts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "posts delete own" on public.posts;
create policy "posts delete own" on public.posts for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports for insert to authenticated
  with check (user_id = (select auth.uid())
              and not exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));
drop policy if exists "reports read own" on public.reports;
create policy "reports read own" on public.reports for select to authenticated using (user_id = (select auth.uid()));

-- 권한: 새 표 자동 공개를 꺼 두었으므로 필요한 것만 직접 연다. 숨김(hidden)·작성자(user_id)는 사용자가 바꿀 수 없다.
revoke all on public.profiles, public.posts, public.reports from anon, authenticated;
grant select on public.profiles, public.posts to anon, authenticated;
grant update (nickname) on public.profiles to authenticated;
grant insert (body, tag_type, tag_ref, tag_name, visited_on) on public.posts to authenticated;
grant update (body, tag_type, tag_ref, tag_name, visited_on) on public.posts to authenticated;
grant delete on public.posts to authenticated;
grant insert (post_id, reason) on public.reports to authenticated;
grant select on public.reports to authenticated;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.handle_new_user(), public.posts_guard(), public.reports_autohide() from public, anon, authenticated;
