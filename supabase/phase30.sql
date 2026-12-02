-- phase30.sql · tdlove v2, giai đoạn 4: thư "Mở khi…" (NEW-07), nhạc của hai đứa (NEW-11), trạng thái "Đang…" (NEW-10),
-- tìm kiếm chung (UX-08), số liệu Tổng kết tháng/năm (NEW-04) và huy hiệu thành tích (NEW-06).
-- Chạy SAU phase29.sql. Chạy lại nhiều lần vẫn an toàn.

-- ============================================================
-- NEW-07: thư "Mở khi…". Viết sẵn cho người kia, họ tự mở khi đúng tâm trạng (khi buồn, khi nhớ…).
-- Người nhận mở lúc nào cũng được; mở thì người viết được báo. Chỉ người viết sửa/xóa.
-- ============================================================
create table if not exists letters(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  open_when text not null check (open_when in ('buon','nho','gian','metmoi','matngu','vui','canlucmanh','xa')),
  body text not null check (char_length(btrim(body)) between 1 and 3000),
  opened_at timestamptz,
  created_at timestamptz not null default now());
create index if not exists letters_space_idx on letters(space_id, created_at desc);
alter table letters enable row level security;
drop policy if exists lt_r on letters; drop policy if exists lt_i on letters; drop policy if exists lt_u on letters; drop policy if exists lt_d on letters;
create policy lt_r on letters for select using (space_id = my_space());
create policy lt_i on letters for insert with check (space_id = my_space() and author = auth.uid() and opened_at is null);
create policy lt_u on letters for update using (author = auth.uid() and opened_at is null) with check (author = auth.uid());
create policy lt_d on letters for delete using (author = auth.uid());
revoke update on letters from authenticated;
grant select, insert, delete on letters to authenticated;
grant update (open_when, body) on letters to authenticated;

-- Người nhận mở thư: ghi lần đầu, trả về true nếu là lần mở đầu tiên (để báo cho người viết)
create or replace function open_letter(p_id uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update letters set opened_at = now() where id = p_id and space_id = my_space() and author <> auth.uid() and opened_at is null;
  return found;
end $$;
revoke all on function open_letter(uuid) from public, anon;
grant execute on function open_letter(uuid) to authenticated;

-- ============================================================
-- NEW-11: nhạc của hai đứa. Chỉ lưu link YouTube / Spotify (trình phát nhúng chính thức), không lưu tệp nhạc.
-- ============================================================
create table if not exists songs(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  added_by uuid not null default auth.uid() references auth.users on delete cascade,
  url text not null check (url ~* '^https://(www\.|m\.|music\.)?(youtube\.com|youtu\.be|open\.spotify\.com)/' and char_length(url) <= 300),
  title text check (title is null or char_length(title) <= 120),
  note text check (note is null or char_length(note) <= 200),
  moment_id uuid references moments on delete set null,
  pinned_on date,                        -- "Bài hôm nay": ngày được ghim
  created_at timestamptz not null default now());
create index if not exists songs_space_idx on songs(space_id, created_at desc);
alter table songs enable row level security;
drop policy if exists sg_all on songs;
create policy sg_all on songs for all using (space_id = my_space()) with check (space_id = my_space());
grant select, insert, update, delete on songs to authenticated;

-- ============================================================
-- NEW-10: trạng thái "Đang…" (ngủ, làm, đi đường, rảnh). Tự hết hạn sau status_until.
-- profiles chỉ cho sửa vài cột (phase4.sql) nên đổi trạng thái qua hàm.
-- ============================================================
alter table profiles add column if not exists status text check (status is null or status in ('ngu','lam','hoc','diduong','ranh','an','tap')),
  add column if not exists status_until timestamptz;
create or replace function set_status(p_status text, p_hours numeric default 3) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Chưa đăng nhập'; end if;
  if p_status is not null and p_status not in ('ngu','lam','hoc','diduong','ranh','an','tap') then raise exception 'Trạng thái không hợp lệ'; end if;
  update profiles set status = p_status,
    status_until = case when p_status is null then null else now() + make_interval(mins => (least(greatest(coalesce(p_hours, 3), 0.25), 24) * 60)::int) end
   where id = auth.uid();
end $$;
revoke all on function set_status(text, numeric) from public, anon;
grant execute on function set_status(text, numeric) to authenticated;

-- ============================================================
-- UX-08: tìm kiếm chung, không phân biệt hoa thường và dấu tiếng Việt.
-- security invoker: RLS của từng bảng vẫn lọc (nhật ký riêng tư của người kia không hiện).
-- ============================================================
create or replace function vn_fold(t text) returns text language sql immutable parallel safe as $$
  select translate(lower(coalesce(t, '')),
    'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ',
    'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd') $$;

create or replace function search_all(q text, lim int default 8) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare p text := '%' || replace(replace(vn_fold(btrim(coalesce(q, ''))), '%', ''), '_', '') || '%'; n int := least(greatest(coalesce(lim, 8), 1), 30);
begin
  if char_length(btrim(coalesce(q, ''))) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(r) from (
    (select 'moment' as kind, id::text as id, title, coalesce(place, '') as sub, taken_on::text as day from moments
      where deleted_at is null and (vn_fold(title) like p or vn_fold(description) like p or vn_fold(place) like p) order by taken_on desc limit n)
    union all
    (select 'diary', id::text, coalesce(nullif(title, ''), 'Nhật ký'), left(coalesce(body, ''), 80), entry_date::text from diary_entries
      where vn_fold(title) like p or vn_fold(body) like p order by entry_date desc limit n)
    union all
    (select 'message', id::text, left(body, 80), '', (created_at at time zone 'Asia/Ho_Chi_Minh')::date::text from messages
      where kind = 'text' and vn_fold(body) like p order by created_at desc limit n)
    union all
    (select 'plan', id::text, name, coalesce(area, ''), start_date::text from plans where vn_fold(name) like p or vn_fold(area) like p order by created_at desc limit n)
    union all
    (select 'place', id::text, name, concat_ws(' · ', area, dish), null from wishlist_places
      where vn_fold(name) like p or vn_fold(area) like p or vn_fold(dish) like p order by created_at desc limit n)
    union all
    (select 'bucket', id::text, title, '', null from bucket_items where vn_fold(title) like p order by created_at desc limit n)
  ) r), '[]'::jsonb);
end $$;
revoke all on function search_all(text, int) from public, anon;
grant execute on function search_all(text, int) to authenticated;

-- ============================================================
-- NEW-04: số liệu Tổng kết cho một khoảng ngày [p_from, p_to] (giờ Việt Nam). security invoker: chỉ đếm thứ mình được xem.
-- ============================================================
create or replace function wrapped_stats(p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = public as $$
  with m as (select sender, kind, created_at at time zone 'Asia/Ho_Chi_Minh' as t from messages
              where (created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
       mo as (select * from moments where deleted_at is null and taken_on between p_from and p_to)
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'messages', (select count(*) from m),
    'messages_me', (select count(*) from m where sender = auth.uid()),
    'photos_chat', (select count(*) from m where kind = 'image'),
    'voice', (select count(*) from m where kind = 'voice'),
    'top_hour', (select extract(hour from t)::int from m group by 1 order by count(*) desc limit 1),
    'busiest_day', (select t::date from m group by 1 order by count(*) desc limit 1),
    'moments', (select count(*) from mo),
    'moment_media', (select count(*) from media x join mo on mo.id = x.moment_id),
    'top_moment', (select to_jsonb(t) from (select mo.id, mo.title, count(h.*) as hearts from mo left join moment_hearts h on h.moment_id = mo.id
                    group by mo.id, mo.title, mo.taken_on order by count(h.*) desc, mo.taken_on desc limit 1) t),
    'places', coalesce((select jsonb_agg(distinct place) from mo where place is not null and place <> ''), '[]'::jsonb),
    'pins', coalesce((select jsonb_agg(jsonb_build_object('lat', lat, 'lng', lng, 'title', title)) from mo where lat is not null), '[]'::jsonb),
    'top_food', (select to_jsonb(t) from (select name, count(*) as n from food_spins
                  where (created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to group by name order by count(*) desc limit 1) t),
    'games', (select count(*) from games where status = 'done' and (created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
    'games_won_me', (select count(*) from games where status = 'done' and winner = auth.uid() and (created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
    'games_won_partner', (select count(*) from games where status = 'done' and winner is not null and winner <> auth.uid() and (created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
    'nudges', (select count(*) from nudges where (created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
    'top_mood_me', (select mood from moods where user_id = auth.uid() and day between p_from and p_to group by mood order by count(*) desc limit 1),
    'top_mood_partner', (select mood from moods where user_id <> auth.uid() and day between p_from and p_to group by mood order by count(*) desc limit 1),
    'bucket_done', (select count(*) from bucket_items where (done_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to),
    'diary', (select count(*) from diary_entries where entry_date between p_from and p_to)
  ) $$;
revoke all on function wrapped_stats(date, date) from public, anon;
grant execute on function wrapped_stats(date, date) to authenticated;

-- ============================================================
-- NEW-06: huy hiệu thành tích. Tính lại mỗi lần gọi từ dữ liệu sẵn có, không cần bảng riêng nên không thể "ghi sai".
-- Trả về danh sách { id, have, goal } — tên, biểu tượng, mô tả nằm ở lib/badges.ts.
-- ============================================================
create or replace function achievements() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sp uuid := my_space(); days int := 0; st date; places int; moments_n int; caro int; games_won int; dq int; streak int; bk int; nud int; letters_n int; songs_n int;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  select start_date into st from spaces where id = sp;
  if st is not null then days := greatest(0, vn_today() - st + 1); end if;
  select count(distinct lower(btrim(place))) into places from moments where space_id = sp and deleted_at is null and coalesce(place, '') <> '';
  select count(*) into moments_n from moments where space_id = sp and deleted_at is null;
  select count(*) into caro from games where space_id = sp and kind = 'caro' and status = 'done' and winner = auth.uid();
  select count(*) into games_won from games where space_id = sp and status = 'done' and winner = auth.uid();
  select count(*) into dq from (select day from daily_answers where space_id = sp group by day having count(distinct user_id) >= 2) t;
  streak := _daily_streak(sp);
  select count(*) into bk from bucket_items where space_id = sp and done_at is not null;
  select count(*) into nud from nudges where space_id = sp and sender = auth.uid();
  select count(*) into letters_n from letters where space_id = sp and author = auth.uid();
  select count(*) into songs_n from songs where space_id = sp;
  return jsonb_build_array(
    jsonb_build_object('id', 'd100', 'have', days, 'goal', 100),
    jsonb_build_object('id', 'd365', 'have', days, 'goal', 365),
    jsonb_build_object('id', 'd1000', 'have', days, 'goal', 1000),
    jsonb_build_object('id', 'm10', 'have', moments_n, 'goal', 10),
    jsonb_build_object('id', 'm100', 'have', moments_n, 'goal', 100),
    jsonb_build_object('id', 'p5', 'have', places, 'goal', 5),
    jsonb_build_object('id', 'p20', 'have', places, 'goal', 20),
    jsonb_build_object('id', 'caro10', 'have', caro, 'goal', 10),
    jsonb_build_object('id', 'win50', 'have', games_won, 'goal', 50),
    jsonb_build_object('id', 'q30', 'have', dq, 'goal', 30),
    jsonb_build_object('id', 'streak7', 'have', streak, 'goal', 7),
    jsonb_build_object('id', 'b10', 'have', bk, 'goal', 10),
    jsonb_build_object('id', 'n100', 'have', nud, 'goal', 100),
    jsonb_build_object('id', 'l3', 'have', letters_n, 'goal', 3),
    jsonb_build_object('id', 's10', 'have', songs_n, 'goal', 10));
end $$;
revoke all on function achievements() from public, anon;
grant execute on function achievements() to authenticated;
