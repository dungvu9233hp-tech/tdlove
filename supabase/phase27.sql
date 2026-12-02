-- phase27.sql · tdlove v2, giai đoạn 1–2 (UX-01, UX-10)
-- Chạy SAU phase26.sql. Chạy lại nhiều lần vẫn an toàn.

-- ============================================================
-- UX-01: home_summary(d) gom 8 truy vấn của Trang chủ làm MỘT lời gọi.
-- security invoker: chạy bằng quyền người gọi nên RLS của từng bảng vẫn lọc như khi truy vấn riêng lẻ
-- (nhật ký riêng tư của người kia, hộp thời gian chưa tới ngày… không lọt ra).
-- d = ngày hôm nay theo máy người dùng (giống cách Trang chủ đang tính), để mốc ngày khớp giờ địa phương.
-- ============================================================
create or replace function home_summary(d date)
returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'unread', (select count(*) from messages where sender <> auth.uid() and seen_at is null),
    'plan', (select to_jsonb(p) from (
        select id, name, start_date from plans
         where status in ('Ý tưởng', 'Đã chốt') and end_date >= d
         order by start_date nulls last limit 1) p),
    'latest', (select to_jsonb(m) from (
        select id, title, taken_on, place from moments
         where deleted_at is null
         order by taken_on desc, created_at desc limit 1) m),
    'specials', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'on_date', on_date, 'yearly', yearly)) from special_dates), '[]'::jsonb),
    'memo', coalesce((select jsonb_agg(to_jsonb(o)) from on_this_day(d) o where not o.is_private or o.author = auth.uid()), '[]'::jsonb),
    'cap_ready', (select count(*) from capsules where author <> auth.uid() and opened_at is null and unlock_at <= now()),
    'cap_wait', (select count(*) from capsules where unlock_at > now()),
    'clips', (select count(*) from clips where sender <> auth.uid() and seen_at is null),
    'games', (select count(*) from games where status = 'playing' and waiting @> array[auth.uid()])
  ) $$;
revoke all on function home_summary(date) from public, anon;
grant execute on function home_summary(date) to authenticated;
