-- 002: 내 기록(2026-12-18 사용자 결정)
-- 글에 사진 1~4장, 공개/나만 보기, '일상' 글(행사·장터·장소를 고르지 않는 글), 글 길이 1000자.
-- 사진은 비공개 저장소(post-photos)에 두고, 공개 글의 사진만 다른 사람이 볼 수 있다(서명된 임시 주소로만 열림).
-- Supabase 대시보드 > SQL Editor에서 001 다음에 한 번 실행한다. 여러 번 실행해도 같은 결과(idempotent).

-- 1) 글 표: 열 추가
alter table public.posts add column if not exists visibility text not null default 'public';
alter table public.posts add column if not exists photos text[] not null default '{}';

-- 2) 글 표: 예전 검사 규칙(글 길이·종류·장소 이름) 지우고 새로 만든다. 이름이 달라도 지워지게 정의로 찾는다.
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.posts'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%tag_type%' or pg_get_constraintdef(oid) ilike '%body%'
           or pg_get_constraintdef(oid) ilike '%tag_name%' or pg_get_constraintdef(oid) ilike '%visibility%'
           or pg_get_constraintdef(oid) ilike '%photos%')
  loop
    execute format('alter table public.posts drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.posts alter column tag_name drop not null;
alter table public.posts add constraint posts_body_len check (char_length(btrim(body)) between 2 and 1000);
alter table public.posts add constraint posts_tag_type check (tag_type in ('event', 'market', 'place', 'free'));
alter table public.posts add constraint posts_tag_name_len check (tag_name is null or char_length(btrim(tag_name)) between 1 and 40);
alter table public.posts add constraint posts_tag_needed check (tag_type = 'free' or tag_name is not null);
alter table public.posts add constraint posts_visibility check (visibility in ('public', 'private'));
alter table public.posts add constraint posts_photos_max check (cardinality(photos) <= 4);

create index if not exists posts_public_idx on public.posts (created_at desc) where visibility = 'public' and hidden = false;

-- 3) 사진 경로 검사: 자기 폴더(사용자 번호/)의 사진만 붙일 수 있다(남의 사진 경로를 끼워 넣지 못하게).
create or replace function public.posts_photos_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.photos) p
             where p !~ ('^' || new.user_id::text || '/[0-9a-f-]{36}\.(jpg|webp)$')) then
    raise exception 'BAD_PHOTO' using hint = '사진 경로가 올바르지 않아요.';
  end if;
  return new;
end $$;
drop trigger if exists posts_photos_guard on public.posts;
create trigger posts_photos_guard before insert or update on public.posts
  for each row execute function public.posts_photos_guard();
revoke all on function public.posts_photos_guard() from public, anon, authenticated;

-- 4) 읽기 규칙: 숨겨지지 않은 '공개' 글만 모두에게, 내 글은 나에게(나만 보기·숨김 포함)
drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts for select to anon, authenticated
  using ((hidden = false and visibility = 'public') or user_id = (select auth.uid()));

-- 신고는 남의 '공개' 글에만
drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.posts p
                          where p.id = post_id and p.user_id <> (select auth.uid()) and p.visibility = 'public'));

-- 5) 쓰기 권한: 새 열 포함
revoke insert, update on public.posts from authenticated;
grant insert (body, tag_type, tag_ref, tag_name, visited_on, visibility, photos) on public.posts to authenticated;
grant update (body, tag_type, tag_ref, tag_name, visited_on, visibility, photos) on public.posts to authenticated;

-- 6) 사진 저장소: 비공개, 1장 1MB 이하, JPG·WEBP만(앱이 올리기 전에 줄이고 위치정보(EXIF)를 지운다)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', false, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "post photos upload own" on storage.objects;
create policy "post photos upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "post photos delete own" on storage.objects;
create policy "post photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 보기: 내 폴더의 사진, 또는 숨겨지지 않은 공개 글에 붙은 사진
drop policy if exists "post photos read" on storage.objects;
create policy "post photos read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'post-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.posts p
               where p.visibility = 'public' and p.hidden = false and storage.objects.name = any (p.photos))
  ));
