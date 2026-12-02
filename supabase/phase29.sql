-- phase29.sql · tdlove v2, giai đoạn 3: câu hỏi mỗi ngày (NEW-02), danh sách "Cùng nhau làm" (NEW-05),
-- cộng điểm cấp độ cho hai tính năng này, và home_summary có thêm số liệu của giai đoạn 3.
-- Chạy SAU phase28.sql. Chạy lại nhiều lần vẫn an toàn.

create or replace function vn_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;
grant execute on function vn_today() to authenticated, service_role;

-- ============================================================
-- NEW-02: câu hỏi mỗi ngày
-- daily_questions: ngân hàng câu hỏi (ai cũng đọc được). space_questions: câu đã giao cho từng Space theo ngày.
-- daily_answers: câu trả lời. KHÔNG có policy nào nên trình duyệt không đọc thẳng được; chỉ các hàm bên dưới
-- trả câu của người kia, và chỉ khi mình đã trả lời cùng ngày (giống cách game_secrets giấu bài).
-- ============================================================
create table if not exists daily_questions(
  id int primary key,
  grp text not null check (grp in ('vui','kyniem','tuonglai','sausac')),
  body text not null check (char_length(body) between 5 and 200),
  active boolean not null default true);
alter table daily_questions enable row level security;
drop policy if exists dq_r on daily_questions;
create policy dq_r on daily_questions for select using (true);
revoke insert, update, delete on daily_questions from authenticated, anon;
grant select on daily_questions to authenticated;

create table if not exists space_questions(
  space_id uuid not null references spaces on delete cascade,
  day date not null,
  question_id int not null references daily_questions,
  primary key (space_id, day));
alter table space_questions enable row level security;
drop policy if exists sq_r on space_questions;
create policy sq_r on space_questions for select using (space_id = my_space());
revoke insert, update, delete on space_questions from authenticated, anon;
grant select on space_questions to authenticated;

create table if not exists daily_answers(
  space_id uuid not null references spaces on delete cascade,
  day date not null,
  user_id uuid not null references auth.users on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (space_id, day, user_id));
alter table daily_answers enable row level security;
revoke all on daily_answers from authenticated, anon;

-- Cả hai người đã trả lời ngày d chưa
create or replace function _daily_both(sp uuid, d date) returns boolean language sql stable security definer set search_path = public as $$
  select count(distinct user_id) >= 2 from daily_answers where space_id = sp and day = d $$;
revoke all on function _daily_both(uuid, date) from public, anon, authenticated;

-- Chuỗi ngày cả hai cùng trả lời. Hôm nay chưa đủ thì tính từ hôm qua (chưa coi là đứt).
-- Được "đóng băng" 1 ngày trống trong mỗi 7 ngày, miễn là ngày ngay trước đó có đủ.
create or replace function _daily_streak(sp uuid) returns int language plpgsql stable security definer set search_path = public as $$
declare d date := vn_today(); n int := 0; gap date := null; i int := 0;
begin
  if not _daily_both(sp, d) then d := d - 1; end if;
  loop
    i := i + 1; exit when i > 1000;
    if _daily_both(sp, d) then n := n + 1;
    else
      exit when n = 0 and gap is null and not _daily_both(sp, d - 1);
      exit when gap is not null and gap - d < 7;
      exit when not _daily_both(sp, d - 1);
      gap := d;
    end if;
    d := d - 1;
  end loop;
  return n;
end $$;
revoke all on function _daily_streak(uuid) from public, anon, authenticated;

-- Giao câu hỏi cho hôm nay nếu chưa có: chọn ngẫu nhiên trong các câu Space này ít được hỏi nhất
create or replace function _daily_assign(sp uuid, d date) returns int language plpgsql security definer set search_path = public as $$
declare q int;
begin
  select question_id into q from space_questions where space_id = sp and day = d;
  if found then return q; end if;
  perform pg_advisory_xact_lock(hashtextextended('daily:' || sp::text, 0));
  select question_id into q from space_questions where space_id = sp and day = d;
  if found then return q; end if;
  select dq.id into q from daily_questions dq
    left join (select question_id, count(*) c from space_questions where space_id = sp group by 1) u on u.question_id = dq.id
   where dq.active order by coalesce(u.c, 0), random() limit 1;
  if q is null then raise exception 'Chưa có câu hỏi nào'; end if;
  insert into space_questions(space_id, day, question_id) values (sp, d, q);
  return q;
end $$;
revoke all on function _daily_assign(uuid, date) from public, anon, authenticated;

-- Câu hỏi hôm nay + câu trả lời. partner chỉ có khi mình đã trả lời.
create or replace function daily_today() returns jsonb language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); d date := vn_today(); q daily_questions; mine text; theirs text; their_done boolean;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  select * into q from daily_questions where id = _daily_assign(sp, d);
  select body into mine from daily_answers where space_id = sp and day = d and user_id = auth.uid();
  select body into theirs from daily_answers where space_id = sp and day = d and user_id <> auth.uid() limit 1;
  their_done := theirs is not null;
  return jsonb_build_object('day', d, 'qid', q.id, 'grp', q.grp, 'body', q.body, 'mine', mine,
    'partner', case when mine is not null then theirs end, 'partner_done', their_done,
    'streak', _daily_streak(sp),
    'days', (select count(*) from (select day from daily_answers where space_id = sp group by day having count(distinct user_id) >= 2) t));
end $$;

-- Trả lời (hoặc sửa câu trả lời) của hôm nay. Trả về như daily_today() và cờ first = lần đầu trả lời hôm nay.
create or replace function answer_daily(p_body text) returns jsonb language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); d date := vn_today(); b text := btrim(coalesce(p_body, '')); first boolean;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  if char_length(b) = 0 then raise exception 'Viết vài chữ trả lời đã nhé'; end if;
  if char_length(b) > 500 then raise exception 'Câu trả lời dài quá (tối đa 500 ký tự)'; end if;
  perform _daily_assign(sp, d);
  first := not exists (select 1 from daily_answers where space_id = sp and day = d and user_id = auth.uid());
  insert into daily_answers(space_id, day, user_id, body) values (sp, d, auth.uid(), b)
    on conflict (space_id, day, user_id) do update set body = excluded.body, updated_at = now();
  return daily_today() || jsonb_build_object('first', first);
end $$;

-- Sổ câu hỏi: các ngày đã qua mình có trả lời, mới nhất trước (20 ngày một lần, cuộn thì gọi tiếp với p_before)
create or replace function daily_history(p_before date default null, p_limit int default 20) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.day desc), '[]'::jsonb) from (
    select sq.day, q.grp, q.body, m.body as mine, o.body as partner
      from space_questions sq
      join daily_questions q on q.id = sq.question_id
      join daily_answers m on m.space_id = sq.space_id and m.day = sq.day and m.user_id = auth.uid()
      left join daily_answers o on o.space_id = sq.space_id and o.day = sq.day and o.user_id <> auth.uid()
     where sq.space_id = my_space() and (p_before is null or sq.day < p_before)
     order by sq.day desc limit least(greatest(coalesce(p_limit, 20), 1), 60)) x $$;

-- Trạng thái ngắn cho Trang chủ: mình còn phải trả lời không, người kia đã trả lời chưa
create or replace function daily_status() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'todo', not exists (select 1 from daily_answers where space_id = my_space() and day = vn_today() and user_id = auth.uid()),
    'partner_done', exists (select 1 from daily_answers where space_id = my_space() and day = vn_today() and user_id <> auth.uid()),
    'streak', _daily_streak(my_space())) $$;

revoke all on function daily_today(), answer_daily(text), daily_history(date, int), daily_status() from public, anon;
grant execute on function daily_today(), answer_daily(text), daily_history(date, int), daily_status() to authenticated;

-- Ngân hàng câu hỏi (tự viết cho tdlove). Thêm câu: thêm dòng với id mới; sửa câu chữ an toàn, không đổi id cũ.
insert into daily_questions(id, grp, body) values
  (1, 'vui', 'Nếu hai đứa được nghỉ phép một tuần bất ngờ, mình sẽ đi đâu?'),
  (2, 'vui', 'Món ăn nào bạn có thể ăn mỗi ngày mà không chán?'),
  (3, 'vui', 'Nếu được chọn một siêu năng lực trong một ngày, bạn chọn gì?'),
  (4, 'vui', 'Bài hát nào làm bạn nhớ tới người ấy?'),
  (5, 'vui', 'Nếu hai đứa mở một quán nhỏ, đó sẽ là quán gì?'),
  (6, 'vui', 'Con vật nào giống người ấy nhất? Vì sao?'),
  (7, 'vui', 'Món quà rẻ tiền nhất mà bạn thích nhất là gì?'),
  (8, 'vui', 'Nếu đổi tên cho nhau một ngày, bạn muốn gọi người ấy là gì?'),
  (9, 'vui', 'Bộ phim nào bạn muốn hai đứa xem lại cùng nhau?'),
  (10, 'vui', 'Thói quen kỳ cục nhất của bạn là gì?'),
  (11, 'vui', 'Nếu được ăn một bữa với bất kỳ ai trên đời (trừ người ấy), bạn chọn ai?'),
  (12, 'vui', 'Món nào người ấy nấu (hoặc mua) mà bạn nhớ nhất?'),
  (13, 'vui', 'Bạn hát karaoke bài gì là "bài tủ"?'),
  (14, 'vui', 'Nếu hai đứa là nhân vật hoạt hình, mình là ai?'),
  (15, 'vui', 'Kỳ nghỉ trong mơ của bạn kéo dài bao lâu và có gì?'),
  (16, 'vui', 'Bạn sợ con gì nhất?'),
  (17, 'vui', 'Biệt danh dễ thương nhất bạn từng được gọi là gì?'),
  (18, 'vui', 'Nếu trúng số, việc đầu tiên bạn làm là gì?'),
  (19, 'vui', 'Mùa nào trong năm bạn thích nhất?'),
  (20, 'vui', 'Bạn là người dậy sớm hay cú đêm? Người ấy thì sao?'),
  (21, 'vui', 'Một trò chơi hồi nhỏ bạn muốn chơi lại với người ấy?'),
  (22, 'vui', 'Đồ uống "chân ái" của bạn là gì?'),
  (23, 'vui', 'Nếu được sống ở một thành phố khác, bạn chọn thành phố nào?'),
  (24, 'vui', 'Bạn muốn hai đứa có một bộ đồ đôi kiểu gì?'),
  (25, 'vui', 'Điều buồn cười nhất xảy ra với hai đứa là gì?'),
  (26, 'kyniem', 'Ấn tượng đầu tiên của bạn về người ấy là gì?'),
  (27, 'kyniem', 'Lúc nào bạn biết mình thích người ấy thật rồi?'),
  (28, 'kyniem', 'Buổi hẹn nào của hai đứa bạn nhớ nhất?'),
  (29, 'kyniem', 'Tin nhắn nào của người ấy làm bạn vui cả ngày?'),
  (30, 'kyniem', 'Món quà nào từ người ấy bạn giữ kỹ nhất?'),
  (31, 'kyniem', 'Lần đầu hai đứa nắm tay là ở đâu?'),
  (32, 'kyniem', 'Khoảnh khắc nào bạn thấy người ấy đẹp nhất?'),
  (33, 'kyniem', 'Chuyến đi nào của hai đứa bạn muốn đi lại?'),
  (34, 'kyniem', 'Lần cãi nhau nào làm hai đứa hiểu nhau hơn?'),
  (35, 'kyniem', 'Bạn nhớ nhất câu nói nào của người ấy?'),
  (36, 'kyniem', 'Lần nào người ấy làm bạn bất ngờ nhất?'),
  (37, 'kyniem', 'Bức ảnh nào của hai đứa bạn thích nhất? Vì sao?'),
  (38, 'kyniem', 'Hôm nào bạn thấy nhớ người ấy nhất?'),
  (39, 'kyniem', 'Điều gì ở ngày đầu quen nhau mà giờ bạn mới dám kể?'),
  (40, 'kyniem', 'Lần đầu gặp gia đình/bạn bè của người ấy, bạn thấy thế nào?'),
  (41, 'kyniem', 'Một ngày bình thường nào với người ấy mà bạn vẫn nhớ?'),
  (42, 'kyniem', 'Bạn từng làm gì "ngốc nghếch" chỉ để được gặp người ấy?'),
  (43, 'kyniem', 'Lần nào người ấy chăm bạn lúc ốm/mệt?'),
  (44, 'kyniem', 'Món ăn nào gắn với một kỷ niệm của hai đứa?'),
  (45, 'kyniem', 'Khoảnh khắc nào bạn thấy tự hào về người ấy?'),
  (46, 'kyniem', 'Bài hát nào gắn với một kỷ niệm của hai đứa?'),
  (47, 'kyniem', 'Lần nào hai đứa cười nhiều nhất?'),
  (48, 'kyniem', 'Bạn thích nhất điều gì ở năm vừa qua của hai đứa?'),
  (49, 'kyniem', 'Nơi nào hai đứa hay quay lại nhất?'),
  (50, 'kyniem', 'Kể một thói quen nhỏ của người ấy mà bạn thấy đáng yêu.'),
  (51, 'tuonglai', 'Năm sau bạn muốn hai đứa cùng làm được điều gì?'),
  (52, 'tuonglai', 'Ngôi nhà mơ ước của hai đứa trông thế nào?'),
  (53, 'tuonglai', 'Bạn muốn hai đứa đi đâu trước khi 30 tuổi?'),
  (54, 'tuonglai', 'Một kỹ năng bạn muốn hai đứa cùng học?'),
  (55, 'tuonglai', 'Bạn hình dung một buổi sáng chủ nhật của hai đứa 5 năm nữa thế nào?'),
  (56, 'tuonglai', 'Bạn muốn nuôi thú cưng gì? Đặt tên gì?'),
  (57, 'tuonglai', 'Một truyền thống nhỏ bạn muốn hai đứa giữ mỗi năm?'),
  (58, 'tuonglai', 'Mục tiêu tiết kiệm chung nào bạn muốn đặt ra?'),
  (59, 'tuonglai', 'Bạn muốn kỷ niệm ngày yêu nhau năm nay thế nào?'),
  (60, 'tuonglai', 'Điều gì bạn muốn hai đứa thay đổi để tốt hơn?'),
  (61, 'tuonglai', 'Bạn muốn già đi cùng người ấy ở đâu?'),
  (62, 'tuonglai', 'Một chuyến đi xa bạn muốn lên kế hoạch thật?'),
  (63, 'tuonglai', 'Nếu viết thư cho hai đứa của 10 năm sau, bạn sẽ viết gì?'),
  (64, 'tuonglai', 'Bạn muốn công việc của mình ra sao trong 3 năm tới? Người ấy giúp được gì?'),
  (65, 'tuonglai', 'Món ăn nào bạn muốn hai đứa học nấu cùng?'),
  (66, 'tuonglai', 'Bạn muốn hai đứa thử môn thể thao nào?'),
  (67, 'tuonglai', 'Một việc thiện nguyện bạn muốn hai đứa làm cùng?'),
  (68, 'tuonglai', 'Bạn muốn ngày cưới (nếu có) đơn giản hay hoành tráng?'),
  (69, 'tuonglai', 'Cuối tuần lý tưởng của hai đứa trong tương lai?'),
  (70, 'tuonglai', 'Bạn muốn tháng tới hai đứa hẹn hò mới lạ ở đâu?'),
  (71, 'sausac', 'Điều gì làm bạn cảm thấy được yêu thương nhất?'),
  (72, 'sausac', 'Khi buồn, bạn muốn người ấy làm gì cho mình?'),
  (73, 'sausac', 'Có điều gì bạn muốn người ấy hiểu về bạn hơn?'),
  (74, 'sausac', 'Điều bạn biết ơn nhất ở người ấy tuần này?'),
  (75, 'sausac', 'Nỗi sợ nào bạn ít khi nói ra?'),
  (76, 'sausac', 'Bạn cần bao nhiêu "khoảng riêng" là thoải mái?'),
  (77, 'sausac', 'Khi giận, bạn muốn được dỗ thế nào?'),
  (78, 'sausac', 'Điều gì ở bản thân bạn đang cố gắng thay đổi?'),
  (79, 'sausac', 'Lời khen nào của người ấy chạm tới bạn nhất?'),
  (80, 'sausac', 'Bạn học được gì từ người ấy?'),
  (81, 'sausac', 'Điều gì làm bạn thấy an toàn khi ở cạnh người ấy?'),
  (82, 'sausac', 'Có lúc nào bạn thấy cô đơn dù đang có người ấy không?'),
  (83, 'sausac', 'Bạn muốn hai đứa nói chuyện với nhau nhiều hơn về chủ đề gì?'),
  (84, 'sausac', 'Một điều nhỏ người ấy làm mà bạn chưa kịp cảm ơn?'),
  (85, 'sausac', 'Ngôn ngữ yêu thương của bạn là gì (lời nói, quà, thời gian, cử chỉ, chạm)?'),
  (86, 'sausac', 'Bạn muốn được xin lỗi theo cách nào?'),
  (87, 'sausac', 'Điều gì khiến bạn tự hào về hai đứa?'),
  (88, 'sausac', 'Gần đây có chuyện gì làm bạn lo mà chưa kể?'),
  (89, 'sausac', 'Bạn định nghĩa "hạnh phúc" thế nào lúc này?'),
  (90, 'sausac', 'Bạn mong người ấy sẽ nhớ về bạn như thế nào?')
on conflict (id) do update set grp = excluded.grp, body = excluded.body;

-- ============================================================
-- NEW-05: danh sách "Cùng nhau làm" (bucket list). Của chung hai người.
-- Thả tim qua bucket_heart() để mỗi người chỉ bật/tắt tim của chính mình.
-- ============================================================
create table if not exists bucket_items(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  grp text not null default 'khac' check (grp in ('anuong','dulich','trainghiem','hoc','khac')),
  due date,
  note text check (note is null or char_length(note) <= 300),
  hearts uuid[] not null default '{}',
  plan_id uuid references plans on delete set null,
  moment_id uuid references moments on delete set null,
  done_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now());
create index if not exists bucket_space_idx on bucket_items(space_id, done_at nulls first, created_at desc);
alter table bucket_items enable row level security;
drop policy if exists bk_r on bucket_items; drop policy if exists bk_i on bucket_items; drop policy if exists bk_u on bucket_items; drop policy if exists bk_d on bucket_items;
create policy bk_r on bucket_items for select using (space_id = my_space());
create policy bk_i on bucket_items for insert with check (space_id = my_space() and created_by = auth.uid() and hearts = '{}');
create policy bk_u on bucket_items for update using (space_id = my_space()) with check (space_id = my_space());
create policy bk_d on bucket_items for delete using (space_id = my_space());
revoke update on bucket_items from authenticated;
grant select, insert, delete on bucket_items to authenticated;
grant update (title, grp, due, note, plan_id, moment_id, done_at) on bucket_items to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bucket_items') then
    alter publication supabase_realtime add table bucket_items;
  end if;
end $$;

create or replace function bucket_heart(p_id uuid) returns uuid[] language plpgsql security definer set search_path = public as $$
declare h uuid[];
begin
  update bucket_items set hearts = case when auth.uid() = any(hearts) then array_remove(hearts, auth.uid()) else hearts || auth.uid() end
   where id = p_id and space_id = my_space() returning hearts into h;
  if not found then raise exception 'Không tìm thấy mục này'; end if;
  return h;
end $$;
revoke all on function bucket_heart(uuid) from public, anon;
grant execute on function bucket_heart(uuid) to authenticated;

-- ============================================================
-- Điểm cấp độ: thêm điểm chung cho mỗi ngày cả hai cùng trả lời câu hỏi và mỗi việc "Cùng nhau làm" đã xong.
-- Giữ nguyên mọi quy tắc cũ của phase15.sql; muốn đổi số thì sửa level_rules().
-- ============================================================
create or replace function level_rules() returns jsonb language sql immutable as $$
  select jsonb_build_object('day_shared', 10, 'img_shared', 2, 'img_personal', 5, 'img_daily_cap', 10, 'daily_shared', 5, 'bucket_shared', 20) $$;

create or replace function level_stats() returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare
  sp uuid := my_space(); r jsonb := level_rules(); st date; d int := 0;
  sh_earn int; sh_spent int; xp int; lv int; ppl jsonb := '{}'::jsonb; p record;
  p_earn int; p_spent int; p_img int; img_all int := 0; pe_sum int := 0; dq int := 0; bk int := 0;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  select start_date into st from spaces where id = sp;
  if st is not null then d := greatest(0, ((now() at time zone 'Asia/Ho_Chi_Minh')::date - st) + 1); end if;

  for p in select id from profiles where space_id = sp loop
    -- ảnh của người này, mỗi ngày (giờ Việt Nam) tính tối đa img_daily_cap
    select coalesce(sum(least(c, (r->>'img_daily_cap')::int)), 0)::int into p_img
      from (select count(*) as c from messages
            where space_id = sp and kind = 'image' and sender = p.id
            group by (created_at at time zone 'Asia/Ho_Chi_Minh')::date) t;
    p_earn := p_img * (r->>'img_personal')::int;
    select coalesce(sum(price), 0)::int into p_spent from shop_buys where space_id = sp and buyer = p.id and paid_from = 'mine';
    img_all := img_all + p_img; pe_sum := pe_sum + p_earn;
    ppl := ppl || jsonb_build_object(p.id::text, jsonb_build_object('images', p_img, 'earned', p_earn, 'spent', p_spent, 'balance', p_earn - p_spent));
  end loop;

  select count(*) into dq from (select day from daily_answers where space_id = sp group by day having count(distinct user_id) >= 2) t;
  select count(*) into bk from bucket_items where space_id = sp and done_at is not null;
  sh_earn := d * (r->>'day_shared')::int + img_all * (r->>'img_shared')::int + dq * (r->>'daily_shared')::int + bk * (r->>'bucket_shared')::int;
  select coalesce(sum(price), 0)::int into sh_spent from shop_buys where space_id = sp and paid_from = 'shared';
  xp := sh_earn + pe_sum;
  lv := level_of(xp);
  return jsonb_build_object(
    'rules', r, 'days', d, 'xp', xp, 'level', lv, 'daily_days', dq, 'bucket_done', bk,
    'level_from', 50 * (lv - 1) * lv, 'level_to', 50 * lv * (lv + 1),
    'shared', jsonb_build_object('earned', sh_earn, 'spent', sh_spent, 'balance', sh_earn - sh_spent),
    'people', ppl);
end $$;
revoke all on function level_rules(), level_stats() from public, anon;
grant execute on function level_rules(), level_stats() to authenticated;

-- ============================================================
-- home_summary v2 (thay bản của phase27): thêm câu hỏi hôm nay, số lần chạm, tâm trạng hôm nay của hai người.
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
    'games', (select count(*) from games where status = 'playing' and waiting @> array[auth.uid()]),
    'daily', daily_status(),
    'daily_todo', case when (daily_status()->>'todo')::boolean then 1 else 0 end,
    'nudge_me', (select count(*) from nudges where sender = auth.uid() and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = vn_today()),
    'nudge_partner', (select count(*) from nudges where sender <> auth.uid() and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = vn_today()),
    'moods', coalesce((select jsonb_agg(jsonb_build_object('user_id', user_id, 'mood', mood, 'note', note, 'is_private', is_private)) from moods where day = vn_today()), '[]'::jsonb),
    'bucket_left', (select count(*) from bucket_items where done_at is null)
  ) $$;
revoke all on function home_summary(date) from public, anon;
grant execute on function home_summary(date) to authenticated;
