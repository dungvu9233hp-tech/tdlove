-- Kiểm thử phase27: home_summary gom đúng số liệu và tôn trọng RLS (nhật ký riêng tư, Space khác).
-- Chạy: psql -v ON_ERROR_STOP=1 -f supabase/tests/phase25_stub.sql -f supabase/tests/v2_stub.sql -f supabase/phase27.sql -f supabase/tests/phase27_test.sql
\set ON_ERROR_STOP on
insert into auth.users(id) values ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002'), ('cccccccc-0000-0000-0000-000000000003');
insert into spaces(id, name) values ('11111111-1111-1111-1111-111111111111', 'ab'), ('22222222-2222-2222-2222-222222222222', 'c');
insert into profiles(id, space_id, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'B'),
  ('cccccccc-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'C');

-- Dữ liệu của Space AB (ghi bằng quyền quản trị)
insert into messages(space_id, sender, body) values
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', 'B nhắn 1'),
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', 'B nhắn 2'),
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'A nhắn');
insert into messages(space_id, sender, body) values ('22222222-2222-2222-2222-222222222222', 'cccccccc-0000-0000-0000-000000000003', 'C nhắn');
insert into plans(space_id, name, status, start_date, end_date) values
  ('11111111-1111-1111-1111-111111111111', 'Đà Lạt', 'Đã chốt', '2026-12-20', '2026-12-22'),
  ('11111111-1111-1111-1111-111111111111', 'Cũ', 'Đã chốt', '2026-01-01', '2026-01-02');
insert into moments(space_id, title, taken_on) values
  ('11111111-1111-1111-1111-111111111111', 'Hồ Tây 2025', '2025-12-03'),
  ('11111111-1111-1111-1111-111111111111', 'Mới nhất', '2026-12-01');
insert into diary_entries(space_id, author, title, entry_date, is_private) values
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', 'Bí mật của B', '2024-12-03', true),
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'Riêng của A', '2024-12-03', true);
insert into capsules(space_id, author, unlock_at) values
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', now() - interval '1 day'),
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', now() + interval '9 day');
insert into clips(space_id, sender) values ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002');
insert into games(space_id, waiting) values ('11111111-1111-1111-1111-111111111111', array['aaaaaaaa-0000-0000-0000-000000000001'::uuid]);
insert into special_dates(space_id, name, on_date) values ('11111111-1111-1111-1111-111111111111', 'Sinh nhật', '2000-05-06');

select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
do $$ declare h jsonb := home_summary('2026-12-03'); begin
  assert (h->>'unread')::int = 2, 'unread = 2 (không tính tin của mình, không tính Space khác): ' || (h->>'unread');
  assert h->'plan'->>'name' = 'Đà Lạt', 'plan sắp tới';
  assert h->'latest'->>'title' = 'Mới nhất', 'moment mới nhất';
  assert jsonb_array_length(h->'specials') = 1, 'ngày đặc biệt';
  -- ngày này năm trước: Moment 2025 + nhật ký riêng của chính A; KHÔNG có nhật ký riêng tư của B
  assert jsonb_array_length(h->'memo') = 2, 'memo = 2: ' || (h->'memo')::text;
  assert not (h->'memo')::text like '%Bí mật của B%', 'không lộ nhật ký riêng tư của B';
  assert (h->>'cap_ready')::int = 1 and (h->>'cap_wait')::int = 1, 'hộp thời gian';
  assert (h->>'clips')::int = 1 and (h->>'games')::int = 1, 'clip và ván chờ';
  raise notice 'home_summary A ok';
end $$;

select t_as('cccccccc-0000-0000-0000-000000000003');
do $$ declare h jsonb := home_summary('2026-12-03'); begin
  assert (h->>'unread')::int = 0 and h->'plan' = 'null'::jsonb and (h->>'clips')::int = 0, 'C không thấy dữ liệu của Space AB';
  raise notice 'home_summary RLS ok';
end $$;
reset role;
\i supabase/phase27.sql
do $$ begin raise notice 'ALL phase27 tests passed'; end $$;
