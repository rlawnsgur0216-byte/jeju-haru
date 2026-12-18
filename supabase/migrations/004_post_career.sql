-- 004: 글에 '제주살이 경력'을 붙일 수 있게 한다(2026-12-18 사용자 결정, 글마다 붙일지 고름).
-- 정확한 입도일은 저장하지 않고 "제주살이 3개월째"처럼 뭉뚱그린 문구만 저장한다(입도일은 기기에만 있음).
-- Supabase 대시보드 > SQL Editor에서 003 다음에 한 번 실행한다. 여러 번 실행해도 같은 결과(idempotent).
-- 실행 전에도 앱은 멈추지 않는다: 경력만 빼고 글이 올라간다.

alter table public.posts add column if not exists jeju_career text;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.posts'::regclass and conname = 'posts_jeju_career_check') then
    alter table public.posts add constraint posts_jeju_career_check
      check (jeju_career is null or jeju_career ~ '^제주살이 [0-9]{1,3}(일|개월|년)째$');
  end if;
end $$;
