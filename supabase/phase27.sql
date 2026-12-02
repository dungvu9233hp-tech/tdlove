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

-- ============================================================
-- UX-10: cài đặt thông báo theo loại + giờ yên tĩnh, mỗi người một dòng.
-- off = các NHÓM đã tắt: chat, moments, fun, games, photobooth, love (chạm, câu hỏi, tâm trạng), anniv (nhắc kỷ niệm).
-- Cuộc gọi không tắt được và vẫn đổ chuông trong giờ yên tĩnh. Giờ yên tĩnh tính theo giờ Việt Nam; quiet_from > quiet_to là qua đêm.
-- Edge Function push / anniversary đọc bảng này bằng service_role trước khi gửi.
-- ============================================================
create table if not exists notif_prefs(
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  off text[] not null default '{}',
  quiet_from time, quiet_to time,
  updated_at timestamptz not null default now(),
  constraint notif_prefs_groups check (off <@ array['chat','moments','fun','games','photobooth','love','anniv']),
  constraint notif_prefs_quiet check ((quiet_from is null) = (quiet_to is null)));
alter table notif_prefs enable row level security;
drop policy if exists np_own on notif_prefs;
create policy np_own on notif_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on notif_prefs from anon;
grant select, insert, update, delete on notif_prefs to authenticated;

-- Có nên gửi thông báo nhóm `grp` cho người `uid` lúc này không? (dùng chung cho push và anniversary)
create or replace function notif_allowed(uid uuid, grp text, at timestamptz default now())
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when grp = 'call' then true
    when p.user_id is null then true
    when grp = any(p.off) then false
    when p.quiet_from is null then true
    else not (case when p.quiet_from <= p.quiet_to
                   then (at at time zone 'Asia/Ho_Chi_Minh')::time >= p.quiet_from and (at at time zone 'Asia/Ho_Chi_Minh')::time < p.quiet_to
                   else (at at time zone 'Asia/Ho_Chi_Minh')::time >= p.quiet_from or (at at time zone 'Asia/Ho_Chi_Minh')::time < p.quiet_to end)
  end
  from (select uid as id) x left join notif_prefs p on p.user_id = x.id $$;
revoke all on function notif_allowed(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function notif_allowed(uuid, text, timestamptz) to service_role;
