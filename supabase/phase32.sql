-- phase32.sql · Quẹt cùng chọn, "2 phút thật", Shiba thú cưng chung, Bảng ghim, nhiều kiểu chạm.
-- Chạy SAU phase31.sql. Chạy lại nhiều lần vẫn an toàn.

-- ============================================================
-- 1. QUẸT CÙNG CHỌN (cơ chế "match" của app hẹn hò, dùng để hai đứa cùng quyết định đi đâu, ăn gì, làm gì)
-- Lượt quẹt của người kia là BÍ MẬT (chỉ đọc được lượt của mình); chỉ khi cả hai cùng thích một thẻ thì mới thành "match".
-- Thẻ có sẵn nằm trong app (lib/swipe.ts, mã thẻ cố định); thẻ tự thêm nằm ở bảng swipe_cards (mã 'c:<uuid>').
-- ============================================================
create table if not exists swipe_cards(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  deck text not null check (deck in ('date','food','home','trip','movie')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now());
alter table swipe_cards enable row level security;
drop policy if exists sc_r on swipe_cards; drop policy if exists sc_i on swipe_cards; drop policy if exists sc_d on swipe_cards;
create policy sc_r on swipe_cards for select using (space_id = my_space());
create policy sc_i on swipe_cards for insert with check (space_id = my_space() and author = auth.uid());
create policy sc_d on swipe_cards for delete using (author = auth.uid());
revoke update on swipe_cards from authenticated;
grant select, insert, delete on swipe_cards to authenticated;

create table if not exists swipes(
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  space_id uuid not null references spaces on delete cascade,
  deck text not null check (deck in ('date','food','home','trip','movie')),
  card text not null check (char_length(card) between 1 and 60),
  liked boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, deck, card));
alter table swipes enable row level security;
drop policy if exists sw_r on swipes;
create policy sw_r on swipes for select using (user_id = auth.uid());     -- KHÔNG đọc được lượt quẹt của người kia
revoke insert, update, delete on swipes from authenticated, anon;
grant select on swipes to authenticated;

create table if not exists swipe_matches(
  space_id uuid not null references spaces on delete cascade,
  deck text not null,
  card text not null,
  title text not null,
  seen_by uuid[] not null default '{}',
  plan_id uuid references plans on delete set null,
  bucket_id uuid references bucket_items on delete set null,
  created_at timestamptz not null default now(),
  primary key (space_id, deck, card));
alter table swipe_matches enable row level security;
drop policy if exists sm_r on swipe_matches; drop policy if exists sm_u on swipe_matches; drop policy if exists sm_d on swipe_matches;
create policy sm_r on swipe_matches for select using (space_id = my_space());
create policy sm_u on swipe_matches for update using (space_id = my_space()) with check (space_id = my_space());
create policy sm_d on swipe_matches for delete using (space_id = my_space());
revoke insert, update on swipe_matches from authenticated;
grant select, delete on swipe_matches to authenticated;
grant update (plan_id, bucket_id) on swipe_matches to authenticated;

-- Quẹt một thẻ. Trả về { match: true } nếu người kia cũng đã thích thẻ này.
create or replace function swipe(p_deck text, p_card text, p_title text, p_liked boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); matched boolean := false; partner uuid;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  if p_card like 'c:%' and not exists (select 1 from swipe_cards where id::text = substr(p_card, 3) and space_id = sp and deck = p_deck) then
    raise exception 'Không tìm thấy thẻ này'; end if;
  if exists (select 1 from swipe_matches where space_id = sp and deck = p_deck and card = p_card) then
    return jsonb_build_object('match', true, 'already', true); end if;
  insert into swipes(user_id, space_id, deck, card, liked) values (auth.uid(), sp, p_deck, p_card, p_liked)
    on conflict (user_id, deck, card) do update set liked = excluded.liked, created_at = now();
  if p_liked then
    select s.user_id into partner from swipes s where s.space_id = sp and s.deck = p_deck and s.card = p_card and s.user_id <> auth.uid() and s.liked limit 1;
    if partner is not null then
      insert into swipe_matches(space_id, deck, card, title, seen_by) values (sp, p_deck, p_card, left(btrim(coalesce(p_title, 'Thẻ')), 120), array[auth.uid()])
        on conflict do nothing;
      matched := found;
      if matched then
        insert into notifications(space_id, user_id, actor, kind, moment_title, body) values (sp, partner, auth.uid(), 'swipe_match', left(btrim(coalesce(p_title, 'Thẻ')), 200), p_deck);
      end if;
    end if;
  end if;
  return jsonb_build_object('match', matched);
end $$;

-- Quay lại lượt quẹt vừa rồi (chỉ khi chưa thành match)
create or replace function unswipe(p_deck text, p_card text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from swipe_matches where space_id = my_space() and deck = p_deck and card = p_card) then return false; end if;
  delete from swipes where user_id = auth.uid() and deck = p_deck and card = p_card;
  return found;
end $$;

-- Quẹt lại từ đầu một bộ (giữ các match)
create or replace function swipe_reset(p_deck text) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from swipes s where s.user_id = auth.uid() and s.deck = p_deck
    and not exists (select 1 from swipe_matches m where m.space_id = s.space_id and m.deck = s.deck and m.card = s.card);
  get diagnostics n = row_count; return n;
end $$;

-- Đánh dấu đã xem màn "Hai đứa cùng muốn!"
create or replace function match_seen(p_deck text, p_card text) returns void language sql security definer set search_path = public as $$
  update swipe_matches set seen_by = array_append(seen_by, auth.uid())
   where space_id = my_space() and deck = p_deck and card = p_card and not (auth.uid() = any(seen_by)) $$;

revoke all on function swipe(text, text, text, boolean), unswipe(text, text), swipe_reset(text), match_seen(text, text) from public, anon;
grant execute on function swipe(text, text, text, boolean), unswipe(text, text), swipe_reset(text), match_seen(text, text) to authenticated;

-- ============================================================
-- 2. "2 PHÚT THẬT" (kiểu BeReal): mỗi ngày một giờ ngẫu nhiên (9:00–21:30 giờ VN), cả hai cùng được báo,
-- có 2 phút để chụp camera sau + camera trước. Chỉ xem được ảnh của người kia SAU KHI mình đã đăng hôm đó.
-- Đăng sau 2 phút vẫn được, nhưng ghi "trễ".
-- ============================================================
create table if not exists real_days(
  space_id uuid not null references spaces on delete cascade,
  day date not null,
  at timestamptz not null,
  notified_at timestamptz,
  primary key (space_id, day));
alter table real_days enable row level security;
drop policy if exists rd_r on real_days;
create policy rd_r on real_days for select using (space_id = my_space());
revoke insert, update, delete on real_days from authenticated, anon;
grant select on real_days to authenticated;

-- Giờ "2 phút thật" của một Space trong ngày d (giao lần đầu khi có người hỏi, hoặc khi hàm hẹn giờ chạy)
create or replace function _real_assign(sp uuid, d date) returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz;
begin
  select at into t from real_days where space_id = sp and day = d;
  if found then return t; end if;
  t := ((d::timestamp + time '09:00' + make_interval(mins => floor(random() * 750)::int)) at time zone 'Asia/Ho_Chi_Minh');
  insert into real_days(space_id, day, at) values (sp, d, t) on conflict do nothing;
  select at into t from real_days where space_id = sp and day = d;
  return t;
end $$;
revoke all on function _real_assign(uuid, date) from public, anon, authenticated;
grant execute on function _real_assign(uuid, date) to service_role;

create table if not exists real_posts(
  space_id uuid not null references spaces on delete cascade,
  day date not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  back_path text not null,
  front_path text,
  caption text check (caption is null or char_length(caption) <= 200),
  late_sec int not null default 0,
  created_at timestamptz not null default now(),
  primary key (space_id, day, user_id));
alter table real_posts enable row level security;

create or replace function _real_posted(d date) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from real_posts where space_id = my_space() and day = d and user_id = auth.uid()) $$;
revoke all on function _real_posted(date) from public, anon;
grant execute on function _real_posted(date) to authenticated;

drop policy if exists rp_r on real_posts; drop policy if exists rp_i on real_posts; drop policy if exists rp_d on real_posts;
create policy rp_r on real_posts for select using (space_id = my_space() and (user_id = auth.uid() or _real_posted(day)));
create policy rp_i on real_posts for insert with check (space_id = my_space() and user_id = auth.uid()
  and split_part(back_path, '/', 1) = my_space()::text and split_part(back_path, '/', 2) = auth.uid()::text
  and (front_path is null or (split_part(front_path, '/', 1) = my_space()::text and split_part(front_path, '/', 2) = auth.uid()::text)));
create policy rp_d on real_posts for delete using (user_id = auth.uid() and day = vn_today());   -- chụp lại trong ngày
revoke update on real_posts from authenticated;
grant select, insert, delete on real_posts to authenticated;

-- Ngày luôn là hôm nay (giờ VN), phải tới giờ mới đăng được, tự tính số giây trễ
create or replace function real_posts_before() returns trigger language plpgsql security definer set search_path = public as $$
declare t timestamptz;
begin
  new.day := vn_today();
  t := _real_assign(new.space_id, new.day);
  if now() < t then raise exception 'Chưa tới giờ 2 phút thật hôm nay'; end if;
  new.late_sec := greatest(0, floor(extract(epoch from now() - t)) - 120)::int;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists real_posts_before_t on real_posts;
create trigger real_posts_before_t before insert on real_posts for each row execute function real_posts_before();

-- Trạng thái hôm nay cho Trang chủ và trang /real
create or replace function real_status() returns jsonb language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); d date := vn_today(); t timestamptz;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  t := _real_assign(sp, d);
  return jsonb_build_object('day', d, 'started', now() >= t, 'at', case when now() >= t then t end,
    'open', now() between t and t + interval '2 minutes', 'ends', case when now() >= t then t + interval '2 minutes' end,
    'mine', exists (select 1 from real_posts where space_id = sp and day = d and user_id = auth.uid()),
    'partner', exists (select 1 from real_posts where space_id = sp and day = d and user_id <> auth.uid()));
end $$;
revoke all on function real_status() from public, anon;
grant execute on function real_status() to authenticated;
-- (giờ của hôm nay chỉ lộ ra khi đã tới, để không ai "canh" trước)
drop policy if exists rd_r on real_days;
create policy rd_r on real_days for select using (space_id = my_space() and at <= now());

-- ============================================================
-- 3. SHIBA THÚ CƯNG CHUNG: độ no và độ vui tự giảm theo giờ; hai đứa cùng chăm.
-- Cho ăn cần "phần ăn": mỗi người mỗi ngày 2 phần + 1 phần cho mỗi việc gắn kết làm trong ngày
-- (trả lời câu hỏi, đăng 2 phút thật, đăng bài/khoảnh khắc; tối đa 6). Cùng chăm trong 10 phút thì được thưởng thêm.
-- ============================================================
create table if not exists pets(
  space_id uuid primary key references spaces on delete cascade,
  name text not null default 'Shiba' check (char_length(btrim(name)) between 1 and 20),
  fed real not null default 80, joy real not null default 80, xp int not null default 0,
  updated_at timestamptz not null default now());
alter table pets enable row level security;
drop policy if exists pt_r on pets;
create policy pt_r on pets for select using (space_id = my_space());
revoke insert, update, delete on pets from authenticated, anon;
grant select on pets to authenticated;

create table if not exists pet_log(
  id bigserial primary key,
  space_id uuid not null references spaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  action text not null check (action in ('feed','play','pat','bath')),
  cocare boolean not null default false,
  created_at timestamptz not null default now());
create index if not exists pet_log_idx on pet_log(space_id, created_at desc);
alter table pet_log enable row level security;
drop policy if exists pl_r on pet_log;
create policy pl_r on pet_log for select using (space_id = my_space());
revoke insert, update, delete on pet_log from authenticated, anon;
grant select on pet_log to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'pet_log') then
    alter publication supabase_realtime add table pet_log; end if;
end $$;

-- Áp dụng hao hụt theo thời gian: no -3/giờ, vui -2/giờ (không dưới 0)
create or replace function _pet_tick(sp uuid) returns pets language plpgsql security definer set search_path = public as $$
declare p pets; h real;
begin
  insert into pets(space_id) values (sp) on conflict do nothing;
  select * into p from pets where space_id = sp for update;
  h := extract(epoch from now() - p.updated_at) / 3600.0;
  if h > 0.01 then
    update pets set fed = greatest(0, fed - 3 * h), joy = greatest(0, joy - 2 * h), updated_at = now() where space_id = sp returning * into p;
  end if;
  return p;
end $$;
revoke all on function _pet_tick(uuid) from public, anon, authenticated;

create or replace function _pet_food(sp uuid, uid uuid) returns int language sql stable security definer set search_path = public as $$
  select least(6, 2
    + (select count(*) from daily_answers where space_id = sp and user_id = uid and day = vn_today())::int
    + (select count(*) from real_posts where space_id = sp and user_id = uid and day = vn_today())::int
    + least(2, (select count(*) from posts where space_id = sp and author = uid and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = vn_today())::int
             + (select count(*) from moments where space_id = sp and author = uid and deleted_at is null and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = vn_today())::int))
  - (select count(*) from pet_log where space_id = sp and user_id = uid and action = 'feed' and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = vn_today())::int $$;
revoke all on function _pet_food(uuid, uuid) from public, anon, authenticated;

create or replace function pet_status() returns jsonb language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); p pets;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  p := _pet_tick(sp);
  return jsonb_build_object('name', p.name, 'full', round(p.fed::numeric, 1), 'joy', round(p.joy::numeric, 1), 'xp', p.xp,
    'level', floor(sqrt(p.xp / 40.0))::int + 1, 'food', greatest(0, _pet_food(sp, auth.uid())),
    'next_play', (select max(created_at) + interval '20 minutes' from pet_log where space_id = sp and user_id = auth.uid() and action = 'play'),
    'next_bath', (select max(created_at) + interval '12 hours' from pet_log where space_id = sp and action = 'bath'),
    'log', coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc) from (select user_id, action, cocare, created_at from pet_log where space_id = sp order by created_at desc limit 12) l), '[]'::jsonb));
end $$;

-- Hành động: feed (cần phần ăn), play (20 phút/lần mỗi người), pat (vuốt ve, 20 giây/lần), bath (tắm, 12 giờ/lần cho cả hai)
create or replace function pet_act(p_action text) returns jsonb language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); p pets; co boolean; df real := 0; dj real := 0; dx int := 0;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  if p_action not in ('feed','play','pat','bath') then raise exception 'Hành động không hợp lệ'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pet:' || sp::text, 0));
  p := _pet_tick(sp);
  -- cùng chăm: người kia vừa làm cùng việc trong 10 phút qua
  co := exists (select 1 from pet_log where space_id = sp and user_id <> auth.uid() and action = p_action and created_at > now() - interval '10 minutes');
  if p_action = 'feed' then
    if _pet_food(sp, auth.uid()) <= 0 then raise exception 'Hết phần ăn hôm nay rồi. Trả lời câu hỏi, đăng 2 phút thật hoặc một bài mới để có thêm nhé'; end if;
    if p.fed >= 98 then raise exception '% no căng bụng rồi, để lát nữa nha', p.name; end if;
    df := 25; dj := 5; dx := 10;
  elsif p_action = 'play' then
    if exists (select 1 from pet_log where space_id = sp and user_id = auth.uid() and action = 'play' and created_at > now() - interval '20 minutes') then raise exception '% đang thở hồng hộc, chơi tiếp sau ít phút nữa nha', p.name; end if;
    if p.fed < 10 then raise exception '% đói quá không chơi nổi, cho ăn trước đã', p.name; end if;
    df := -5; dj := 20; dx := 8;
  elsif p_action = 'pat' then
    if exists (select 1 from pet_log where space_id = sp and user_id = auth.uid() and action = 'pat' and created_at > now() - interval '20 seconds') then
      return pet_status() || jsonb_build_object('cocare', false, 'skipped', true); end if;
    dj := 4; dx := 1;
  else
    if exists (select 1 from pet_log where space_id = sp and action = 'bath' and created_at > now() - interval '12 hours') then raise exception '% vừa tắm rồi, thơm phức luôn!', p.name; end if;
    dj := 10; dx := 15;
  end if;
  if co then df := df * 1.4; dj := dj * 1.4; dx := dx * 2; end if;
  update pets set fed = least(100, greatest(0, fed + df)), joy = least(100, greatest(0, joy + dj)), xp = xp + dx where space_id = sp;
  insert into pet_log(space_id, user_id, action, cocare) values (sp, auth.uid(), p_action, co);
  return pet_status() || jsonb_build_object('cocare', co);
end $$;

create or replace function pet_rename(p_name text) returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 20 then raise exception 'Tên từ 1 đến 20 ký tự'; end if;
  perform _pet_tick(my_space());
  update pets set name = btrim(p_name) where space_id = my_space();
end $$;
revoke all on function pet_status(), pet_act(text), pet_rename(text) from public, anon;
grant execute on function pet_status(), pet_act(text), pet_rename(text) to authenticated;

-- ============================================================
-- 4. BẢNG GHIM: một nét vẽ hoặc dòng chữ ghim lên Trang chủ của người kia (giống widget vẽ của app cặp đôi).
-- ============================================================
create table if not exists pins(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('doodle','note')),
  path text,
  body text check (body is null or char_length(body) <= 200),
  color text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  hearted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint pins_content check ((kind = 'doodle' and path is not null) or (kind = 'note' and char_length(btrim(coalesce(body, ''))) >= 1)));
create index if not exists pins_space_idx on pins(space_id, created_at desc);
alter table pins enable row level security;
drop policy if exists pn_r on pins; drop policy if exists pn_i on pins; drop policy if exists pn_d on pins;
create policy pn_r on pins for select using (space_id = my_space());
create policy pn_i on pins for insert with check (space_id = my_space() and author = auth.uid() and hearted_at is null
  and (path is null or (split_part(path, '/', 1) = my_space()::text and split_part(path, '/', 2) = auth.uid()::text)));
create policy pn_d on pins for delete using (author = auth.uid());
revoke update on pins from authenticated;
grant select, insert, delete on pins to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'pins') then
    alter publication supabase_realtime add table pins; end if;
end $$;

create or replace function pin_heart(p_id uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update pins set hearted_at = now() where id = p_id and space_id = my_space() and author <> auth.uid() and hearted_at is null;
  return found;
end $$;
revoke all on function pin_heart(uuid) from public, anon;
grant execute on function pin_heart(uuid) to authenticated;

-- ============================================================
-- 5. NHIỀU KIỂU CHẠM: nhớ, ôm, hôn, véo má, cù lét (mỗi kiểu một nhịp rung, một hiệu ứng)
-- ============================================================
alter table nudges add column if not exists kind text not null default 'nho';
alter table nudges drop constraint if exists nudges_kind_check;
alter table nudges add constraint nudges_kind_check check (kind in ('nho','om','hon','veo','cu'));

create or replace function send_nudge(p_kind text) returns jsonb language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); d date := vn_today(); last_push timestamptz; do_push boolean; pend int; me_n int; pa_n int;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  if coalesce(p_kind, 'nho') not in ('nho','om','hon','veo','cu') then raise exception 'Kiểu chạm không hợp lệ'; end if;
  perform pg_advisory_xact_lock(hashtextextended('nudge:' || auth.uid()::text, 0));
  if (select count(*) from nudges where sender = auth.uid() and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Chạm nhiều quá rồi, nghỉ tay một chút nha';
  end if;
  select max(created_at) into last_push from nudges where sender = auth.uid() and pushed;
  do_push := last_push is null or last_push < now() - interval '5 minutes';
  select count(*) into pend from nudges where sender = auth.uid() and not pushed and created_at >= coalesce(last_push, '-infinity');
  insert into nudges(space_id, sender, pushed, kind) values (sp, auth.uid(), do_push, coalesce(p_kind, 'nho'));
  select count(*) filter (where sender = auth.uid()), count(*) filter (where sender <> auth.uid())
    into me_n, pa_n from nudges where space_id = sp and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d;
  return jsonb_build_object('me', me_n, 'partner', pa_n, 'push', do_push, 'pending', pend + 1, 'kind', coalesce(p_kind, 'nho'));
end $$;
create or replace function send_nudge() returns jsonb language sql security definer set search_path = public as $$ select send_nudge('nho') $$;
revoke all on function send_nudge(text), send_nudge() from public, anon;
grant execute on function send_nudge(text), send_nudge() to authenticated;

-- ============================================================
-- 6. Đọc tệp ảnh của "2 phút thật" và Bảng ghim (bổ sung cho policy đọc bucket media)
-- ============================================================
drop policy if exists fun_media_read on storage.objects;
create policy fun_media_read on storage.objects for select to authenticated using (
  bucket_id = 'media' and (
    exists (select 1 from public.real_posts r where r.space_id = my_space() and (r.user_id = auth.uid() or public._real_posted(r.day)) and name in (r.back_path, r.front_path))
    or exists (select 1 from public.pins p where p.space_id = my_space() and name = p.path)));

-- ============================================================
-- 7. Thông báo trong app: thêm "match" và "ghim mới"
-- ============================================================
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'moment', 'moment_comment', 'moment_reply', 'pb_post', 'pb_comment', 'pb_reply',
  'feed_post', 'feed_reel', 'feed_comment', 'feed_reply', 'feed_react', 'story', 'story_react',
  'swipe_match', 'pin'));

create or replace function notify_pin() returns trigger language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  for r in select id from profiles where space_id = new.space_id and id <> new.author loop
    insert into notifications(space_id, user_id, actor, kind, moment_title, body)
    values (new.space_id, r, new.author, 'pin', case when new.kind = 'doodle' then 'một nét vẽ' else left(new.body, 200) end, '');
  end loop;
  return null;
end $$;
drop trigger if exists pins_notify_t on pins;
create trigger pins_notify_t after insert on pins for each row execute function notify_pin();
revoke all on function notify_pin(), real_posts_before() from public, anon, authenticated;

-- ============================================================
-- 8. home_summary (thay bản phase31): thêm thú cưng, 2 phút thật, ghim mới nhất, match chưa xem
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
    'bucket_left', (select count(*) from bucket_items where done_at is null),
    'feed_new', (select count(*) from posts p where p.author <> auth.uid() and p.created_at > now() - interval '14 days'
                  and not exists (select 1 from post_views v where v.post_id = p.id and v.user_id = auth.uid())),
    'story_new', (select count(*) from stories s where s.author <> auth.uid() and s.expires_at > now()
                  and not exists (select 1 from story_views v where v.story_id = s.id and v.viewer = auth.uid())),
    'real', real_status(),
    'real_todo', case when (real_status()->>'started')::boolean and not (real_status()->>'mine')::boolean then 1 else 0 end,
    'pet', (select jsonb_build_object('name', p.name, 'full', greatest(0, p.fed - 3 * extract(epoch from now() - p.updated_at) / 3600.0),
                                      'joy', greatest(0, p.joy - 2 * extract(epoch from now() - p.updated_at) / 3600.0)) from pets p),
    'pin', (select to_jsonb(x) from (select id, author, kind, path, body, color, hearted_at, created_at from pins order by created_at desc limit 1) x),
    'match_new', (select count(*) from swipe_matches where not (auth.uid() = any(seen_by)))
  ) $$;
revoke all on function home_summary(date) from public, anon;
grant execute on function home_summary(date) to authenticated;

-- ============================================================
-- 9. Cho Edge Function `real` (chạy mỗi 5 phút bằng pg_cron): giao giờ hôm nay cho mọi Space, trả về các Space
-- vừa tới giờ (trong 30 phút qua) và chưa báo, đồng thời đánh dấu đã báo (gọi lại không báo trùng).
-- ============================================================
create or replace function real_due() returns table(space_id uuid) language plpgsql security definer set search_path = public as $$
declare s record;
begin
  for s in select id from spaces loop perform _real_assign(s.id, vn_today()); end loop;
  return query update real_days r set notified_at = now()
    where r.day = vn_today() and r.at <= now() and r.at > now() - interval '30 minutes' and r.notified_at is null
    returning r.space_id;
end $$;
revoke all on function real_due() from public, anon, authenticated;
grant execute on function real_due() to service_role;
