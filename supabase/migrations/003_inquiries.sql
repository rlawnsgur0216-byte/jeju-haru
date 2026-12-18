-- 003: 앱 안 문의(2026-12-18 사용자 결정). 로그인한 사람만 쓰고, 자기 문의와 답변만 볼 수 있다.
-- 문의 사진은 비공개 저장소(inquiry-photos)에 두고 본인만 연다. 답변(answer)은 운영자가 Supabase 대시보드 Table Editor에서 적는다.
-- Supabase 대시보드 > SQL Editor에서 002 다음에 한 번 실행한다. 여러 번 실행해도 같은 결과(idempotent).

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category text not null,
  body text not null,
  photos text[] not null default '{}',
  status text not null default 'open',
  answer text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.inquiries drop constraint if exists inquiries_category;
alter table public.inquiries add constraint inquiries_category check (category in ('bug', 'data', 'report', 'privacy', 'etc'));
alter table public.inquiries drop constraint if exists inquiries_body_len;
alter table public.inquiries add constraint inquiries_body_len check (char_length(btrim(body)) between 5 and 2000);
alter table public.inquiries drop constraint if exists inquiries_photos_max;
alter table public.inquiries add constraint inquiries_photos_max check (cardinality(photos) <= 3);
alter table public.inquiries drop constraint if exists inquiries_status;
alter table public.inquiries add constraint inquiries_status check (status in ('open', 'answered'));

create index if not exists inquiries_user_idx on public.inquiries (user_id, created_at desc);

-- 사진 경로는 자기 폴더만, 하루 10건까지(도배 방지)
create or replace function public.inquiries_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.photos) p
             where p !~ ('^' || new.user_id::text || '/[0-9a-f-]{36}\.(jpg|webp)$')) then
    raise exception 'BAD_PHOTO' using hint = '사진 경로가 올바르지 않아요.';
  end if;
  if (select count(*) from public.inquiries i
      where i.user_id = new.user_id and i.created_at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMIT_INQUIRY' using hint = '문의는 하루 10건까지예요.';
  end if;
  return new;
end $$;
drop trigger if exists inquiries_guard on public.inquiries;
create trigger inquiries_guard before insert on public.inquiries
  for each row execute function public.inquiries_guard();
revoke all on function public.inquiries_guard() from public, anon, authenticated;

alter table public.inquiries enable row level security;

drop policy if exists "inquiries read own" on public.inquiries;
create policy "inquiries read own" on public.inquiries for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "inquiries insert own" on public.inquiries;
create policy "inquiries insert own" on public.inquiries for insert to authenticated
  with check (user_id = (select auth.uid()));

-- 사용자는 쓰기(category, body, photos)만. 고치기·지우기·답변 쓰기는 못 한다(답변은 대시보드에서).
revoke all on public.inquiries from anon, authenticated;
grant select on public.inquiries to authenticated;
grant insert (category, body, photos) on public.inquiries to authenticated;

-- 문의 사진 저장소: 비공개, 1장 1MB 이하, JPG·WEBP만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inquiry-photos', 'inquiry-photos', false, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "inquiry photos upload own" on storage.objects;
create policy "inquiry photos upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'inquiry-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "inquiry photos read own" on storage.objects;
create policy "inquiry photos read own" on storage.objects for select to authenticated
  using (bucket_id = 'inquiry-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "inquiry photos delete own" on storage.objects;
create policy "inquiry photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'inquiry-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
