-- Kiểm thử phase31: Bảng tin, Story, Reels.
-- Chạy: như phase30_test.sql, thêm -f supabase/phase31.sql -f supabase/tests/phase31_test.sql ở cuối.
\set ON_ERROR_STOP on
reset role;
grant select on storage.objects to authenticated;
-- ===== Bài viết + tệp =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
insert into posts(id, space_id, body, feeling) values ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Hôm nay trời đẹp', 'hạnh phúc');
insert into post_media(post_id, space_id, kind, path, thumb_path) values ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'image',
  '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/feed/a.jpg', '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/feed/a_t.jpg');
do $$ begin
  begin insert into post_media(post_id, space_id, kind, path) values ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'image', '11111111-1111-1111-1111-111111111111/bbbbbbbb-0000-0000-0000-000000000002/x.jpg');
    assert false, 'không gắn tệp trong thư mục người khác'; exception when insufficient_privilege then null; end;
  begin insert into posts(space_id, author, body) values ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', 'giả mạo');
    assert false, 'không đăng thay người khác'; exception when insufficient_privilege then null; end;
  begin insert into posts(space_id, body, bg) values ('11111111-1111-1111-1111-111111111111', 'x', 'b99'); assert false, 'nền lạ'; exception when check_violation then null; end;
  raise notice 'post write ok';
end $$;
reset role;
insert into storage.objects(bucket_id, name, owner_id) values ('media', '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/feed/a.jpg', 'aaaaaaaa-0000-0000-0000-000000000001');

select t_as('bbbbbbbb-0000-0000-0000-000000000002');
set role authenticated;
do $$ begin
  assert (select count(*) from posts) = 1 and (select count(*) from post_media) = 1, 'B thấy bài và tệp';
  assert (select count(*) from storage.objects where bucket_id = 'media' and name like '%/feed/a.jpg') = 1, 'B đọc được tệp ảnh của bài';
  -- B không sửa được bài của A
  update posts set body = 'sửa trộm' where id = 'f0000000-0000-0000-0000-000000000001';
  assert (select body from posts where id = 'f0000000-0000-0000-0000-000000000001') = 'Hôm nay trời đẹp', 'B không sửa bài của A';
  delete from posts where id = 'f0000000-0000-0000-0000-000000000001';
  assert (select count(*) from posts) = 1, 'B không xóa bài của A';
  insert into post_reactions(post_id, space_id, kind) values ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'love');
  update post_reactions set kind = 'haha' where post_id = 'f0000000-0000-0000-0000-000000000001';
  insert into post_comments(id, post_id, space_id, body) values ('c0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Đẹp quá');
  insert into post_views(post_id, space_id) values ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111');
  raise notice 'react/comment ok';
end $$;
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  insert into post_comments(id, post_id, space_id, parent_id, body) values ('c0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'c0000000-0000-0000-0000-000000000001', 'Cảm ơn');
  begin insert into post_comments(post_id, space_id, parent_id, body) values ('f0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'c0000000-0000-0000-0000-000000000002', 'cấp 3');
    assert false, 'chỉ trả lời một cấp'; exception when insufficient_privilege then null; end;
  -- A là chủ bài: xóa được bình luận của B dưới bài mình
  delete from post_comments where id = 'c0000000-0000-0000-0000-000000000001';
  assert (select count(*) from post_comments) = 0, 'chủ bài xóa bình luận (kéo theo câu trả lời)';
  assert (select count(*) from notifications where user_id = auth.uid() and kind = 'feed_react' and body = 'love') = 1, 'A nhận thông báo cảm xúc, chỉ một lần dù B đổi cảm xúc';
  assert (select count(*) from notifications where user_id = auth.uid() and kind = 'feed_comment') = 1, 'A nhận thông báo bình luận';
  raise notice 'comment rules + notify ok';
end $$;
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin
  assert (select count(*) from notifications where kind in ('feed_post')) = 1, 'B nhận thông báo bài mới';
  assert (select count(*) from notifications where kind = 'feed_reply') = 1, 'B nhận thông báo trả lời';
  raise notice 'notify partner ok';
end $$;
select t_as('cccccccc-0000-0000-0000-000000000003');
do $$ begin
  assert (select count(*) from posts) = 0 and (select count(*) from post_media) = 0 and (select count(*) from post_reactions) = 0, 'C không thấy gì';
  assert (select count(*) from storage.objects where name like '%/feed/a.jpg') = 0, 'C không đọc được tệp';
  begin insert into post_reactions(post_id, space_id, kind) values ('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'like');
    assert false, 'C không thả cảm xúc bài Space khác'; exception when insufficient_privilege then null; end;
  raise notice 'post isolation ok';
end $$;

-- ===== Story =====
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
insert into stories(id, space_id, kind, body, bg) values ('50000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'text', 'Nhớ quá', 'b3');
do $$ begin
  begin insert into stories(space_id, kind, body, expires_at) values ('11111111-1111-1111-1111-111111111111', 'text', 'x', now() + interval '30 days');
    assert false, 'không cho tin sống quá 24 giờ'; exception when insufficient_privilege then null; end;
  begin insert into stories(space_id, kind) values ('11111111-1111-1111-1111-111111111111', 'image'); assert false, 'tin ảnh phải có tệp'; exception when check_violation then null; end;
  raise notice 'story write ok';
end $$;
reset role;
-- một tin đã hết hạn của A
insert into stories(id, space_id, author, kind, body, created_at, expires_at) values ('50000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'text', 'Tin cũ', now() - interval '2 days', now() - interval '1 day');
select t_as('bbbbbbbb-0000-0000-0000-000000000002');
set role authenticated;
do $$ declare h jsonb; begin
  assert (select count(*) from stories) = 1, 'B chỉ thấy tin còn hạn';
  h := home_summary(vn_today());
  assert (h->>'story_new')::int = 1 and (h->>'feed_new')::int = 0, 'home: 1 tin chưa xem, bài đã xem: ' || h::text;
  insert into story_views(story_id, space_id) values ('50000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111');
  update story_views set reaction = 'love' where story_id = '50000000-0000-0000-0000-000000000001';
  begin insert into story_views(story_id, space_id) values ('50000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111');
    assert false, 'không xem được tin hết hạn'; exception when insufficient_privilege then null; end;
  assert (home_summary(vn_today())->>'story_new')::int = 0, 'đã xem thì hết chấm mới';
  raise notice 'story view ok';
end $$;
select t_as('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  assert (select count(*) from stories) = 2, 'A xem lại cả tin cũ (Kho tin)';
  assert (select viewer from story_views) = 'bbbbbbbb-0000-0000-0000-000000000002', 'A biết B đã xem';
  assert (select count(*) from notifications where user_id = auth.uid() and kind = 'story_react') = 1, 'A nhận thông báo B thả tim vào tin';
  begin update notif_prefs set off = '{feed}'; exception when others then raise; end;
  raise notice 'story archive ok';
end $$;
reset role;
\i supabase/phase31.sql
do $$ begin raise notice 'ALL phase31 tests passed'; end $$;
