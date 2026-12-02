-- Kiểm thử phase28 + phase29: chạm "Nhớ em", tâm trạng, câu hỏi mỗi ngày, "Cùng nhau làm", điểm cấp độ, home_summary v2.
-- Chạy: psql -v ON_ERROR_STOP=1 -f supabase/tests/phase25_stub.sql -f supabase/tests/v2_stub.sql -f supabase/phase15.sql \
--        -f supabase/phase27.sql -f supabase/phase28.sql -f supabase/phase29.sql -f supabase/tests/phase29_test.sql
\set ON_ERROR_STOP on
insert into auth.users(id) values ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002'), ('cccccccc-0000-0000-0000-000000000003');
insert into spaces(id, name, start_date) values ('11111111-1111-1111-1111-111111111111', 'ab', vn_today() - 9), ('22222222-2222-2222-2222-222222222222', 'c', null);
insert into profiles(id, space_id, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'B'),
  ('cccccccc-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'C');

-- ===== NEW-01: chạm "Nhớ em" =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
do $$ declare r jsonb; begin
  r := send_nudge(); assert (r->>'push')::boolean and (r->>'me')::int = 1, 'lần đầu: gửi push';
  r := send_nudge(); assert not (r->>'push')::boolean and (r->>'me')::int = 2, 'trong 5 phút: không push lại';
  r := send_nudge(); assert (r->>'pending')::int = 2, 'gộp các lần chưa báo: ' || r::text;
  begin insert into nudges(space_id, sender) values ('11111111-1111-1111-1111-111111111111', auth.uid()); assert false, 'không ghi thẳng vào nudges';
  exception when insufficient_privilege then null; end;
  raise notice 'nudge ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ declare r jsonb := send_nudge(); begin
  assert (r->>'partner')::int = 3 and (r->>'me')::int = 1 and (r->>'push')::boolean, 'B thấy 3 lần của A: ' || r::text;
  raise notice 'nudge partner ok';
end $$;

-- ===== NEW-03: tâm trạng (riêng tư bị RLS chặn) =====
insert into moods(space_id, day, mood, note, is_private) values ('11111111-1111-1111-1111-111111111111', vn_today(), 'buon', 'mệt việc', true);
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
insert into moods(space_id, day, mood) values ('11111111-1111-1111-1111-111111111111', vn_today(), 'vui');
do $$ begin
  assert (select count(*) from moods) = 1, 'A không thấy tâm trạng riêng tư của B';
  begin insert into moods(space_id, day, mood) values ('11111111-1111-1111-1111-111111111111', vn_today() - 10, 'vui'); assert false, 'không ghi ngày xa';
  exception when insufficient_privilege or check_violation then null; end;
  begin insert into moods(space_id, day, mood) values ('11111111-1111-1111-1111-111111111111', vn_today() + 1, 'meo'); assert false, 'tâm trạng lạ';
  exception when check_violation then null; end;
  raise notice 'mood ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
update moods set is_private = false where user_id = auth.uid();
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin assert (select count(*) from moods) = 2, 'B bỏ riêng tư thì A thấy'; raise notice 'mood share ok'; end $$;

-- ===== NEW-02: câu hỏi mỗi ngày =====
do $$ declare r jsonb; begin
  r := daily_today();
  assert r->>'body' is not null and r->'mine' = 'null'::jsonb and not (r->>'partner_done')::boolean, 'câu hỏi hôm nay, chưa ai trả lời';
  begin perform * from daily_answers; assert false, 'không đọc thẳng daily_answers';
  exception when insufficient_privilege then null; end;
  r := answer_daily('  Đi Đà Lạt  ');
  assert r->>'mine' = 'Đi Đà Lạt' and (r->>'first')::boolean, 'đã trả lời, bỏ khoảng trắng';
  r := answer_daily('Đi Đà Lạt và Hội An');
  assert not (r->>'first')::boolean and r->>'mine' = 'Đi Đà Lạt và Hội An', 'sửa câu trả lời';
  begin perform answer_daily('   '); assert false, 'trả lời rỗng'; exception when raise_exception then null; end;
  raise notice 'daily answer ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ declare r jsonb; q1 int; begin
  r := daily_today(); q1 := (r->>'qid')::int;
  assert (r->>'partner_done')::boolean, 'B biết A đã trả lời';
  assert r->'partner' = 'null'::jsonb, 'B CHƯA trả lời thì không thấy câu của A';
  r := answer_daily('Hội An');
  assert r->>'partner' = 'Đi Đà Lạt và Hội An', 'B trả lời xong thì thấy câu của A';
  assert (r->>'qid')::int = q1, 'cùng một câu hỏi cho cả Space';
  assert (r->>'streak')::int = 1 and (r->>'days')::int = 1, 'chuỗi 1 ngày: ' || r::text;
  raise notice 'daily reveal ok';
end $$;
select t_as('cccccccc-0000-0000-0000-000000000003');
do $$ declare r jsonb := daily_today(); begin
  assert r->'partner' = 'null'::jsonb and not (r->>'partner_done')::boolean, 'C ở Space khác không thấy gì';
  raise notice 'daily isolation ok';
end $$;
reset role;
-- Chuỗi ngày: thêm câu trả lời các ngày trước (quản trị) — hôm qua đủ, hôm kia TRỐNG (đóng băng), 3 và 4 ngày trước đủ, 5 ngày trước trống, 6 ngày trước đủ
do $$ declare sp uuid := '11111111-1111-1111-1111-111111111111'; k int; begin
  foreach k in array array[1, 3, 4, 6] loop
    insert into space_questions(space_id, day, question_id) values (sp, vn_today() - k, k);
    insert into daily_answers(space_id, day, user_id, body) values (sp, vn_today() - k, 'aaaaaaaa-0000-0000-0000-000000000001', 'a'), (sp, vn_today() - k, 'bbbbbbbb-0000-0000-0000-000000000002', 'b');
  end loop;
  -- hôm nay(1) + hôm qua(1) + đóng băng hôm kia + 3,4 ngày trước(2) = 4; ngày 5 trống lần hai trong 7 ngày => dừng
  assert _daily_streak(sp) = 4, 'streak có đóng băng = 4, được ' || _daily_streak(sp);
  raise notice 'daily streak ok';
end $$;
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
do $$ declare h jsonb := daily_history(); begin
  assert jsonb_array_length(h) = 5, 'sổ câu hỏi 5 ngày A đã trả lời: ' || jsonb_array_length(h);
  assert h->0->>'mine' = 'Đi Đà Lạt và Hội An' and h->0->>'partner' = 'Hội An', 'mới nhất trước';
  assert jsonb_array_length(daily_history(vn_today() - 2)) = 3, 'trang tiếp theo';
  raise notice 'daily history ok';
end $$;

-- ===== NEW-05: Cùng nhau làm =====
insert into bucket_items(id, space_id, title, grp) values ('b0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Ngắm bình minh ở biển', 'dulich');
do $$ declare h uuid[]; begin
  h := bucket_heart('b0000000-0000-0000-0000-000000000001'); assert h = array['aaaaaaaa-0000-0000-0000-000000000001'::uuid], 'thả tim';
  begin update bucket_items set hearts = '{}'; assert false, 'không sửa thẳng hearts';
  exception when insufficient_privilege then null; end;
  begin insert into bucket_items(space_id, title, hearts) values ('11111111-1111-1111-1111-111111111111', 'x', array['bbbbbbbb-0000-0000-0000-000000000002'::uuid]); assert false, 'không tạo sẵn tim';
  exception when insufficient_privilege or check_violation then null; end;
  update bucket_items set done_at = now() where id = 'b0000000-0000-0000-0000-000000000001';
  raise notice 'bucket ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ declare h uuid[] := bucket_heart('b0000000-0000-0000-0000-000000000001'); begin
  assert array_length(h, 1) = 2, 'B thả tim thêm'; h := bucket_heart('b0000000-0000-0000-0000-000000000001');
  assert h = array['aaaaaaaa-0000-0000-0000-000000000001'::uuid], 'B bỏ tim, tim của A còn';
  raise notice 'bucket heart ok';
end $$;
select t_as('cccccccc-0000-0000-0000-000000000003');
do $$ begin
  assert (select count(*) from bucket_items) = 0, 'C không thấy';
  begin perform bucket_heart('b0000000-0000-0000-0000-000000000001'); assert false, 'C không thả tim được'; exception when raise_exception then null; end;
  raise notice 'bucket isolation ok';
end $$;

-- ===== Điểm cấp độ + home_summary v2 =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
do $$ declare s jsonb := level_stats(); h jsonb := home_summary(vn_today()); begin
  -- 10 ngày * 10 + 5 ngày câu hỏi * 5 + 1 việc xong * 20 = 145
  assert (s->>'daily_days')::int = 5 and (s->>'bucket_done')::int = 1, 'đếm câu hỏi/việc xong: ' || s::text;
  assert (s->'shared'->>'earned')::int = 145, 'điểm chung = 145, được ' || (s->'shared'->>'earned');
  assert (h->>'daily_todo')::int = 0 and (h->'daily'->>'partner_done')::boolean, 'home: câu hỏi đã xong';
  assert (h->>'nudge_me')::int = 3 and (h->>'nudge_partner')::int = 1, 'home: số lần chạm';
  assert jsonb_array_length(h->'moods') = 2 and (h->>'bucket_left')::int = 0, 'home: tâm trạng và bucket';
  raise notice 'level + home ok';
end $$;
reset role;
\i supabase/phase28.sql
\i supabase/phase29.sql
do $$ begin raise notice 'ALL phase28-29 tests passed'; end $$;
