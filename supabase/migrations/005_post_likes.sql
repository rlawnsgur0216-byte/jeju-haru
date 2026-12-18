-- 005: 커뮤니티 글 좋아요(2026-12-18 사용자 결정, 댓글은 만들지 않음).
-- 로그인한 사람이 '공개' 글에 하트를 한 번 누를 수 있다(다시 누르면 취소).
-- 누가 눌렀는지는 본인만 볼 수 있고, 다른 사람에게는 개수(posts.like_count)만 보인다.
-- Supabase 대시보드 > SQL Editor에서 004 다음에 한 번 실행한다. 여러 번 실행해도 같은 결과(idempotent).
-- 실행 전에도 앱은 멈추지 않는다: 좋아요 버튼만 숨겨진다.

-- 1) 글 표: 좋아요 개수(사용자가 직접 바꿀 수 없음. 아래 트리거만 바꾼다)
alter table public.posts add column if not exists like_count integer not null default 0;

-- 2) 좋아요 표: 글 하나에 한 사람 한 번
create table if not exists public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_likes_user_idx on public.post_likes (user_id);

alter table public.post_likes enable row level security;

-- 내가 누른 것만 본다(누가 눌렀는지는 다른 사람에게 보이지 않음)
drop policy if exists "likes read own" on public.post_likes;
create policy "likes read own" on public.post_likes for select to authenticated
  using (user_id = (select auth.uid()));

-- 숨겨지지 않은 공개 글에만 누를 수 있다
drop policy if exists "likes insert own" on public.post_likes;
create policy "likes insert own" on public.post_likes for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.posts p
                          where p.id = post_id and p.visibility = 'public' and p.hidden = false));

drop policy if exists "likes delete own" on public.post_likes;
create policy "likes delete own" on public.post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.post_likes from anon;
grant select, insert, delete on public.post_likes to authenticated;
revoke update on public.post_likes from authenticated;

-- 3) 개수 맞추기: 누르면 +1, 취소하면 -1
create or replace function public.post_likes_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists post_likes_count on public.post_likes;
create trigger post_likes_count after insert or delete on public.post_likes
  for each row execute function public.post_likes_count();
revoke all on function public.post_likes_count() from public, anon, authenticated;

-- 4) 좋아요 개수만 바뀔 때는 글의 '고친 시각'을 바꾸지 않는다(글에 '고침'이 붙지 않게)
create or replace function public.posts_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.like_count is distinct from old.like_count
     and (to_jsonb(new) - 'like_count' - 'updated_at') = (to_jsonb(old) - 'like_count' - 'updated_at') then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before update on public.posts for each row execute function public.posts_touch_updated_at();

-- 5) 이미 있는 좋아요로 개수 다시 세기(여러 번 실행해도 맞게)
update public.posts p set like_count = (select count(*) from public.post_likes l where l.post_id = p.id)
where like_count <> (select count(*) from public.post_likes l where l.post_id = p.id);
