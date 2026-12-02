-- Kiểm thử phase30: thư "Mở khi…", nhạc, trạng thái, tìm kiếm không dấu, tổng kết, huy hiệu.
-- Chạy: như phase29_test.sql, thêm -f supabase/phase30.sql -f supabase/tests/phase30_test.sql ở cuối.
\set ON_ERROR_STOP on
reset role;
-- ===== NEW-07: thư Mở khi… =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
insert into letters(id, space_id, open_when, body) values ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'buon', 'Thương em nhiều');
do $$ begin
  assert not open_letter('e0000000-0000-0000-0000-000000000001'), 'người viết không tự "mở" thư của mình';
  begin insert into letters(space_id, open_when, body, opened_at) values ('11111111-1111-1111-1111-111111111111', 'nho', 'x', now()); assert false, 'không tạo thư đã mở';
  exception when insufficient_privilege or check_violation then null; end;
  begin update letters set opened_at = now(); assert false, 'không tự sửa opened_at'; exception when insufficient_privilege then null; end;
  raise notice 'letters write ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin
  assert open_letter('e0000000-0000-0000-0000-000000000001'), 'B mở lần đầu';
  assert not open_letter('e0000000-0000-0000-0000-000000000001'), 'mở lần hai không báo nữa';
  update letters set body = 'sửa trộm' where id = 'e0000000-0000-0000-0000-000000000001';
  assert (select body from letters where id = 'e0000000-0000-0000-0000-000000000001') = 'Thương em nhiều', 'B không sửa được thư của A';
  raise notice 'letters open ok';
end $$;
select t_as('cccccccc-0000-0000-0000-000000000003');
do $$ begin assert (select count(*) from letters) = 0 and not open_letter('e0000000-0000-0000-0000-000000000001'), 'C không thấy, không mở được'; raise notice 'letters isolation ok'; end $$;

-- ===== NEW-11: nhạc =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
insert into songs(space_id, url, title) values ('11111111-1111-1111-1111-111111111111', 'https://www.youtube.com/watch?v=abc', 'Bài của tụi mình');
do $$ begin
  begin insert into songs(space_id, url) values ('11111111-1111-1111-1111-111111111111', 'javascript:alert(1)'); assert false, 'link lạ bị chặn';
  exception when check_violation then null; end;
  begin insert into songs(space_id, url) values ('11111111-1111-1111-1111-111111111111', 'https://evil.com/youtube.com/x'); assert false, 'tên miền lạ bị chặn';
  exception when check_violation then null; end;
  raise notice 'songs ok';
end $$;

-- ===== NEW-10: trạng thái =====
do $$ begin
  perform set_status('ngu', 8);
  assert (select status from profiles where id = auth.uid()) = 'ngu', 'đặt trạng thái';
  assert (select status_until from profiles where id = auth.uid()) > now() + interval '7 hours', 'hết hạn sau 8 giờ';
  begin update profiles set status = 'ranh' where id = auth.uid(); assert false, 'không sửa thẳng cột status'; exception when insufficient_privilege then null; end;
  begin perform set_status('bay'); assert false, 'trạng thái lạ'; exception when raise_exception then null; end;
  perform set_status(null);
  assert (select status from profiles where id = auth.uid()) is null, 'xóa trạng thái';
  raise notice 'status ok';
end $$;

-- ===== UX-08: tìm kiếm không dấu, theo RLS =====
reset role;
insert into moments(space_id, title, place, taken_on, lat, lng) values ('11111111-1111-1111-1111-111111111111', 'Chiều ở Hồ Tây', 'Hà Nội', vn_today() - 3, 21.05, 105.82);
insert into diary_entries(space_id, author, title, body, is_private) values ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', 'Bí mật', 'Hồ Tây đẹp quá', true);
insert into wishlist_places(space_id, name, dish) values ('11111111-1111-1111-1111-111111111111', 'Quán Đỗ', 'Bún đậu');
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
do $$ declare r jsonb; begin
  r := search_all('ho tay');
  assert jsonb_array_length(r) = 1 and r->0->>'kind' = 'moment', 'gõ không dấu tìm ra khoảnh khắc, KHÔNG ra nhật ký riêng tư của B: ' || r::text;
  r := search_all('BUN DAU'); assert r->0->>'kind' = 'place', 'tìm quán theo món, không phân biệt hoa thường';
  assert jsonb_array_length(search_all('h')) = 0, 'từ khóa quá ngắn';
  assert jsonb_array_length(search_all('%')) = 0, 'không cho ký tự đại diện';
  raise notice 'search ok';
end $$;
select t_as('cccccccc-0000-0000-0000-000000000003');
do $$ begin assert jsonb_array_length(search_all('ho tay')) = 0, 'C không tìm thấy dữ liệu Space khác'; raise notice 'search isolation ok'; end $$;

-- ===== NEW-04: tổng kết + NEW-06: huy hiệu =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
do $$ declare w jsonb := wrapped_stats(vn_today() - 30, vn_today()); a jsonb := achievements(); begin
  assert (w->>'moments')::int = 1 and w->'places'->>0 = 'Hà Nội' and jsonb_array_length(w->'pins') = 1, 'tổng kết khoảnh khắc: ' || w::text;
  assert (w->>'nudges')::int = 4 and (w->>'bucket_done')::int = 1, 'tổng kết chạm và việc xong';
  assert (w->>'diary')::int = 0, 'không đếm nhật ký riêng tư của người kia';
  assert jsonb_array_length(a) = 15, 'đủ 15 huy hiệu';
  assert (select (x->>'have')::int from jsonb_array_elements(a) x where x->>'id' = 'd100') = 10, 'ngày bên nhau = 10';
  assert (select (x->>'have')::int from jsonb_array_elements(a) x where x->>'id' = 'l3') = 1, 'đã viết 1 thư';
  raise notice 'wrapped + achievements ok';
end $$;
reset role;
\i supabase/phase30.sql
do $$ begin raise notice 'ALL phase30 tests passed'; end $$;
