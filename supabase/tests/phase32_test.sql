-- Kiểm thử phase32: Quẹt cùng chọn, 2 phút thật, Shiba thú cưng chung, Bảng ghim, nhiều kiểu chạm.
-- Chạy: như phase31_test.sql, thêm -f supabase/phase32.sql -f supabase/tests/phase32_test.sql ở cuối.
\set ON_ERROR_STOP on
reset role;
-- ===== 1. Quẹt cùng chọn =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
do $$ declare r jsonb; begin
  r := swipe('date', 'd01', 'Picnic ở công viên', true);  assert not (r->>'match')::boolean, 'A thích trước: chưa match';
  r := swipe('date', 'd02', 'Leo núi', false);
  r := swipe('food', 'f01', 'Lẩu', true);
  assert (select count(*) from swipes) = 3, 'A thấy lượt của mình';
  begin insert into swipes(space_id, deck, card, liked) values ('11111111-1111-1111-1111-111111111111', 'date', 'x', true); assert false, 'không ghi thẳng';
  exception when insufficient_privilege then null; end;
  begin perform swipe('date', 'c:00000000-0000-0000-0000-000000000000', 'x', true); assert false, 'thẻ tự thêm lạ'; exception when raise_exception then null; end;
  raise notice 'swipe A ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ declare r jsonb; begin
  assert (select count(*) from swipes) = 0, 'B KHÔNG thấy lượt quẹt của A';
  r := swipe('date', 'd02', 'Leo núi', true);  assert not (r->>'match')::boolean, 'A không thích leo núi: không match';
  r := swipe('date', 'd01', 'Picnic ở công viên', true);  assert (r->>'match')::boolean, 'cả hai thích picnic: match';
  r := swipe('food', 'f01', 'Lẩu', false); assert not (r->>'match')::boolean, 'B không thích lẩu';
  assert (select count(*) from swipe_matches) = 1, 'một match';
  assert not unswipe('date', 'd01'), 'match rồi thì không quay lại được';
  assert unswipe('food', 'f01'), 'quay lại lượt chưa match';
  raise notice 'swipe match ok';
end $$;
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  assert (select count(*) from notifications where user_id = auth.uid() and kind = 'swipe_match') = 1, 'A nhận thông báo match';
  assert (home_summary(vn_today())->>'match_new')::int = 1, 'A chưa xem màn match';
  perform match_seen('date', 'd01');
  assert (home_summary(vn_today())->>'match_new')::int = 0, 'đã xem';
  assert swipe_reset('date') = 1, 'quẹt lại: xóa lượt d02, giữ match d01';
  raise notice 'swipe seen/reset ok';
end $$;
select t_as('cccccccc-0000-0000-0000-000000000003');
do $$ begin assert (select count(*) from swipe_matches) = 0, 'C không thấy match'; raise notice 'swipe isolation ok'; end $$;

-- ===== 2. 2 phút thật =====
reset role;
-- giờ hôm nay của Space AB đặt sẵn là 5 phút trước; Space C là 1 giờ sau
insert into real_days(space_id, day, at) values ('11111111-1111-1111-1111-111111111111', vn_today(), now() - interval '5 minutes'), ('22222222-2222-2222-2222-222222222222', vn_today(), now() + interval '1 hour')
  on conflict (space_id, day) do update set at = excluded.at;
select t_as('cccccccc-0000-0000-0000-000000000003');
set role authenticated;
do $$ declare s jsonb := real_status(); begin
  assert not (s->>'started')::boolean and s->'at' = 'null'::jsonb, 'chưa tới giờ thì không lộ giờ';
  assert (select count(*) from real_days) = 0, 'không đọc trước được giờ của hôm nay';
  begin insert into real_posts(space_id, back_path) values ('22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222/cccccccc-0000-0000-0000-000000000003/r.jpg');
    assert false, 'chưa tới giờ thì không đăng'; exception when raise_exception then null; end;
  raise notice 'real not yet ok';
end $$;
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
do $$ declare s jsonb; begin
  s := real_status(); assert (s->>'started')::boolean and not (s->>'open')::boolean, 'đã tới giờ, quá 2 phút';
  insert into real_posts(space_id, back_path, front_path, day) values ('11111111-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/real/b.jpg', '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/real/f.jpg', '2000-01-01');
  assert (select day from real_posts) = vn_today(), 'ngày luôn là hôm nay dù gửi ngày khác';
  assert (select late_sec from real_posts) between 170 and 200, 'trễ ~3 phút: ' || (select late_sec from real_posts);
  raise notice 'real post ok';
end $$;
reset role;
insert into storage.objects(bucket_id, name, owner_id) values ('media', '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/real/b.jpg', 'aaaaaaaa-0000-0000-0000-000000000001');
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
set role authenticated;
do $$ begin
  assert (select count(*) from real_posts) = 0, 'B chưa đăng: KHÔNG thấy ảnh của A';
  assert (select count(*) from storage.objects where name like '%/real/b.jpg') = 0, 'B chưa đăng: không đọc được tệp';
  assert (real_status()->>'partner')::boolean, 'nhưng biết A đã đăng';
  insert into real_posts(space_id, back_path) values ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111/bbbbbbbb-0000-0000-0000-000000000002/real/x.jpg');
  assert (select count(*) from real_posts) = 2, 'B đăng xong thì thấy cả hai';
  assert (select count(*) from storage.objects where name like '%/real/b.jpg') = 1, 'và đọc được tệp';
  raise notice 'real reveal ok';
end $$;
reset role;
do $$ declare n int; begin
  update real_days set notified_at = null;
  select count(*) into n from real_due(); assert n = 1, 'Space AB tới giờ: báo 1 lần';
  select count(*) into n from real_due(); assert n = 0, 'gọi lại không báo trùng';
  raise notice 'real_due ok';
end $$;

-- ===== 3. Shiba thú cưng chung =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
do $$ declare r jsonb; f int; begin
  r := pet_status(); assert r->>'name' = 'Shiba' and (r->>'full')::numeric = 80, 'thú cưng mới: ' || r::text;
  f := (r->>'food')::int; assert f = 6, 'A: 2 phần cơ bản + câu hỏi + 2 phút thật + bài/khoảnh khắc hôm nay, tối đa 6: ' || f;
  r := pet_act('feed'); assert (r->>'full')::numeric > 99 and (r->>'food')::int = 5 and not (r->>'cocare')::boolean, 'cho ăn';
  begin perform pet_act('feed'); assert false, 'no căng thì không cho ăn'; exception when raise_exception then null; end;
  r := pet_act('play'); begin perform pet_act('play'); assert false, 'chơi phải chờ 20 phút'; exception when raise_exception then null; end;
  r := pet_act('pat'); r := pet_act('pat'); assert (r->>'skipped')::boolean, 'vuốt ve liên tục thì bỏ qua (không lỗi)';
  begin perform pet_act('bay'); assert false, 'hành động lạ'; exception when raise_exception then null; end;
  begin update pets set xp = 99999; assert false, 'không sửa thẳng'; exception when insufficient_privilege then null; end;
  raise notice 'pet act ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ declare r jsonb; begin
  r := pet_act('play'); assert (r->>'cocare')::boolean, 'B chơi trong 10 phút sau A: cùng chăm';
  perform pet_rename('Bông');
  assert (pet_status()->>'name') = 'Bông', 'đổi tên';
  assert (home_summary(vn_today())->'pet'->>'name') = 'Bông', 'home có thú cưng';
  raise notice 'pet cocare ok';
end $$;
reset role;
update pets set updated_at = now() - interval '10 hours';
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
do $$ declare r jsonb := pet_status(); begin
  assert (r->>'full')::numeric between 55 and 61 and (r->>'joy')::numeric between 78 and 82, '88 no sau 10 giờ còn ~58, vui 100 còn ~80: ' || r::text;
  raise notice 'pet decay ok';
end $$;

-- ===== 4. Bảng ghim =====
insert into pins(id, space_id, kind, body) values ('a1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'note', 'Nhớ ăn sáng nha');
do $$ begin
  assert not pin_heart('a1000000-0000-0000-0000-000000000001'), 'không tự thả tim ghim của mình';
  begin insert into pins(space_id, kind, path) values ('11111111-1111-1111-1111-111111111111', 'doodle', '11111111-1111-1111-1111-111111111111/bbbbbbbb-0000-0000-0000-000000000002/x.png');
    assert false, 'không ghim tệp của người khác'; exception when insufficient_privilege then null; end;
  begin insert into pins(space_id, kind) values ('11111111-1111-1111-1111-111111111111', 'note'); assert false, 'ghim rỗng'; exception when check_violation then null; end;
  raise notice 'pin write ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin
  assert (home_summary(vn_today())->'pin'->>'body') = 'Nhớ ăn sáng nha', 'B thấy ghim mới nhất ở Trang chủ';
  assert pin_heart('a1000000-0000-0000-0000-000000000001') and not pin_heart('a1000000-0000-0000-0000-000000000001'), 'thả tim một lần';
  assert (select count(*) from notifications where user_id = auth.uid() and kind = 'pin') = 1, 'B nhận thông báo ghim';
  raise notice 'pin read ok';
end $$;

-- ===== 5. Nhiều kiểu chạm =====
do $$ declare r jsonb; begin
  r := send_nudge('om'); assert r->>'kind' = 'om', 'ôm';
  r := send_nudge(); assert r->>'kind' = 'nho', 'hàm cũ vẫn chạy';
  begin perform send_nudge('dam'); assert false, 'kiểu lạ'; exception when raise_exception then null; end;
  assert (select count(*) from nudges where kind = 'om') = 1, 'đã lưu kiểu chạm';
  raise notice 'nudge kinds ok';
end $$;
reset role;
\i supabase/phase32.sql
do $$ begin raise notice 'ALL phase32 tests passed'; end $$;
