-- phase31.sql · Bảng tin, Story (tin 24 giờ) và Reels của hai đứa, kiểu Facebook.
-- Chạy SAU phase30.sql. Chạy lại nhiều lần vẫn an toàn.
--
-- Nguyên tắc (giống các phase trước):
--  * Mọi bảng khóa theo Space (my_space()); người ngoài không đọc/ghi được gì.
--  * Ảnh/video nằm chung bucket `media`, thư mục <space_id>/<user_id>/feed/...; policy đọc bổ sung ở cuối tệp
--    (Postgres cộng dồn các policy SELECT nên không phải sửa policy cũ của phase17/19).
--  * Story hết hạn sau 24 giờ: người kia không đọc được nữa (cả dòng lẫn tệp), chỉ người đăng xem lại trong "Kho tin".
--  * Thông báo trong app do trigger tạo, dùng chung bảng notifications của phase25.

-- ============================================================
-- 1. Bài viết (post) và Reels (reel = bài có đúng một video dọc, xem ở màn hình Reels)
-- ============================================================
create table if not exists posts(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null default 'post' check (kind in ('post','reel')),
  body text not null default '' check (char_length(body) <= 5000),
  bg text check (bg is null or bg in ('b1','b2','b3','b4','b5','b6','b7','b8')),   -- nền màu cho bài chỉ có chữ ngắn
  feeling text check (feeling is null or char_length(feeling) <= 40),               -- "đang cảm thấy hạnh phúc"
  place text check (place is null or char_length(place) <= 120),
  created_at timestamptz not null default now(),
  edited_at timestamptz);
create index if not exists posts_space_idx on posts(space_id, created_at desc);
create index if not exists posts_reel_idx on posts(space_id, created_at desc) where kind = 'reel';
alter table posts enable row level security;
drop policy if exists po_r on posts; drop policy if exists po_i on posts; drop policy if exists po_u on posts; drop policy if exists po_d on posts;
create policy po_r on posts for select using (space_id = my_space());
create policy po_i on posts for insert with check (space_id = my_space() and author = auth.uid() and edited_at is null);
create policy po_u on posts for update using (author = auth.uid()) with check (author = auth.uid() and space_id = my_space());
create policy po_d on posts for delete using (author = auth.uid());
revoke update on posts from authenticated;
grant select, insert, delete on posts to authenticated;
grant update (body, bg, feeling, place, edited_at) on posts to authenticated;

create table if not exists post_media(
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  space_id uuid not null references spaces on delete cascade,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('image','video')),
  path text not null, thumb_path text,
  width int, height int, duration real,
  ord smallint not null default 0);
create index if not exists post_media_post_idx on post_media(post_id, ord);
create index if not exists post_media_space_idx on post_media(space_id);
alter table post_media enable row level security;
drop policy if exists pm_r on post_media; drop policy if exists pm_i on post_media; drop policy if exists pm_d on post_media;
create policy pm_r on post_media for select using (space_id = my_space());
-- chỉ gắn tệp vào bài của chính mình, và tệp phải nằm trong thư mục của chính mình
create policy pm_i on post_media for insert with check (
  space_id = my_space() and author = auth.uid()
  and exists (select 1 from posts p where p.id = post_id and p.author = auth.uid() and p.space_id = my_space())
  and split_part(path, '/', 1) = my_space()::text and split_part(path, '/', 2) = auth.uid()::text
  and (thumb_path is null or (split_part(thumb_path, '/', 1) = my_space()::text and split_part(thumb_path, '/', 2) = auth.uid()::text)));
create policy pm_d on post_media for delete using (author = auth.uid());
revoke update on post_media from authenticated;
grant select, insert, delete on post_media to authenticated;

-- Cảm xúc kiểu Facebook: mỗi người một cảm xúc mỗi bài (đổi được)
create table if not exists post_reactions(
  post_id uuid not null references posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  space_id uuid not null references spaces on delete cascade,
  kind text not null check (kind in ('like','love','care','haha','wow','sad','angry')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id));
alter table post_reactions enable row level security;
drop policy if exists pr_r on post_reactions; drop policy if exists pr_i on post_reactions; drop policy if exists pr_u on post_reactions; drop policy if exists pr_d on post_reactions;
create policy pr_r on post_reactions for select using (space_id = my_space());
create policy pr_i on post_reactions for insert with check (user_id = auth.uid() and space_id = my_space()
  and exists (select 1 from posts p where p.id = post_id and p.space_id = my_space()));
create policy pr_u on post_reactions for update using (user_id = auth.uid()) with check (user_id = auth.uid() and space_id = my_space());
create policy pr_d on post_reactions for delete using (user_id = auth.uid());
revoke update on post_reactions from authenticated;
grant select, insert, delete on post_reactions to authenticated;
grant update (kind, created_at) on post_reactions to authenticated;

-- Bình luận: trả lời được một cấp (giống Khoảnh khắc)
create table if not exists post_comments(
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  space_id uuid not null references spaces on delete cascade,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  parent_id uuid references post_comments on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now());
create index if not exists post_comments_post_idx on post_comments(post_id, created_at);
alter table post_comments enable row level security;
drop policy if exists pc_r on post_comments; drop policy if exists pc_i on post_comments; drop policy if exists pc_d on post_comments;
create policy pc_r on post_comments for select using (space_id = my_space());
create policy pc_i on post_comments for insert with check (author = auth.uid() and space_id = my_space()
  and exists (select 1 from posts p where p.id = post_id and p.space_id = my_space())
  and (parent_id is null or exists (select 1 from post_comments c where c.id = post_comments.parent_id and c.post_id = post_comments.post_id and c.parent_id is null)));
-- xóa: bình luận của mình, hoặc bình luận nằm dưới bài của mình (như Facebook)
create policy pc_d on post_comments for delete using (author = auth.uid()
  or exists (select 1 from posts p where p.id = post_id and p.author = auth.uid()));
revoke update on post_comments from authenticated;
grant select, insert, delete on post_comments to authenticated;

-- Đã xem: để biết bài/reel nào người kia chưa xem (chấm mới, "Đã xem")
create table if not exists post_views(
  post_id uuid not null references posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  space_id uuid not null references spaces on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (post_id, user_id));
alter table post_views enable row level security;
drop policy if exists pv_r on post_views; drop policy if exists pv_i on post_views;
create policy pv_r on post_views for select using (space_id = my_space());
create policy pv_i on post_views for insert with check (user_id = auth.uid() and space_id = my_space()
  and exists (select 1 from posts p where p.id = post_id and p.space_id = my_space()));
revoke update, delete on post_views from authenticated;
grant select, insert on post_views to authenticated;

-- ============================================================
-- 2. Story (tin 24 giờ)
-- ============================================================
create table if not exists stories(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('image','video','text')),
  path text, thumb_path text,
  body text check (body is null or char_length(body) <= 300),   -- chữ trên ảnh, hoặc nội dung tin chữ
  bg text check (bg is null or bg in ('b1','b2','b3','b4','b5','b6','b7','b8')),
  duration real check (duration is null or duration <= 31),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  constraint stories_content check ((kind = 'text' and path is null and char_length(btrim(coalesce(body, ''))) >= 1) or (kind <> 'text' and path is not null)));
create index if not exists stories_space_idx on stories(space_id, expires_at desc);
alter table stories enable row level security;
drop policy if exists st_r on stories; drop policy if exists st_i on stories; drop policy if exists st_d on stories;
-- người kia chỉ đọc tin còn hạn; người đăng đọc cả tin cũ (Kho tin)
create policy st_r on stories for select using (space_id = my_space() and (author = auth.uid() or expires_at > now()));
create policy st_i on stories for insert with check (space_id = my_space() and author = auth.uid()
  and expires_at <= now() + interval '24 hours 1 minute'
  and (path is null or (split_part(path, '/', 1) = my_space()::text and split_part(path, '/', 2) = auth.uid()::text))
  and (thumb_path is null or (split_part(thumb_path, '/', 1) = my_space()::text and split_part(thumb_path, '/', 2) = auth.uid()::text)));
create policy st_d on stories for delete using (author = auth.uid());
revoke update on stories from authenticated;
grant select, insert, delete on stories to authenticated;

create table if not exists story_views(
  story_id uuid not null references stories on delete cascade,
  viewer uuid not null default auth.uid() references auth.users on delete cascade,
  space_id uuid not null references spaces on delete cascade,
  seen_at timestamptz not null default now(),
  reaction text check (reaction is null or reaction in ('like','love','care','haha','wow','sad','angry')),
  primary key (story_id, viewer));
alter table story_views enable row level security;
drop policy if exists sv_r on story_views; drop policy if exists sv_i on story_views; drop policy if exists sv_u on story_views;
create policy sv_r on story_views for select using (space_id = my_space());
create policy sv_i on story_views for insert with check (viewer = auth.uid() and space_id = my_space()
  and exists (select 1 from stories s where s.id = story_id and s.space_id = my_space() and s.expires_at > now()));
create policy sv_u on story_views for update using (viewer = auth.uid()) with check (viewer = auth.uid() and space_id = my_space());
revoke update, delete on story_views from authenticated;
grant select, insert on story_views to authenticated;
grant update (reaction) on story_views to authenticated;

-- ============================================================
-- 3. Đọc tệp ảnh/video của Bảng tin, Story (bổ sung cho policy đọc bucket media của phase17/19)
-- ============================================================
drop policy if exists feed_media_read on storage.objects;
create policy feed_media_read on storage.objects for select to authenticated using (
  bucket_id = 'media' and (
    exists (select 1 from public.post_media pm where pm.space_id = my_space() and name in (pm.path, pm.thumb_path))
    or exists (select 1 from public.stories s where s.space_id = my_space() and (s.author = auth.uid() or s.expires_at > now()) and name in (s.path, s.thumb_path))));

-- ============================================================
-- 4. Realtime: bài mới, cảm xúc, bình luận, tin mới hiện ngay trên máy người kia
-- ============================================================
do $$ declare t text; begin
  foreach t in array array['posts','post_reactions','post_comments','stories','story_views'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;

-- ============================================================
-- 5. Thông báo trong app (chuông 🔔): dùng lại bảng notifications của phase25/26
-- ============================================================
alter table notifications add column if not exists feed_post_id uuid references posts(id) on delete cascade;
alter table notifications add column if not exists story_id uuid references stories(id) on delete cascade;
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'moment', 'moment_comment', 'moment_reply', 'pb_post', 'pb_comment', 'pb_reply',
  'feed_post', 'feed_reel', 'feed_comment', 'feed_reply', 'feed_react', 'story', 'story_react'));
create index if not exists notifications_feed_idx on notifications(feed_post_id) where feed_post_id is not null;

create or replace function feed_title(p posts) returns text language sql immutable as $$
  select left(coalesce(nullif(btrim(p.body), ''), case when p.kind = 'reel' then 'Reel mới' else 'Bài viết có ảnh' end), 200) $$;

create or replace function notify_feed_post() returns trigger language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  for r in select id from profiles where space_id = new.space_id and id <> new.author loop
    insert into notifications(space_id, user_id, actor, kind, feed_post_id, moment_title, body)
    values (new.space_id, r, new.author, case when new.kind = 'reel' then 'feed_reel' else 'feed_post' end, new.id, feed_title(new), '');
  end loop;
  return null;
end $$;
drop trigger if exists posts_notify_t on posts;
create trigger posts_notify_t after insert on posts for each row execute function notify_feed_post();

create or replace function notify_feed_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare r uuid; p posts;
begin
  select * into p from posts where id = new.post_id;
  for r in select id from profiles where space_id = new.space_id and id <> new.author loop
    insert into notifications(space_id, user_id, actor, kind, feed_post_id, moment_title, body)
    values (new.space_id, r, new.author, case when new.parent_id is null then 'feed_comment' else 'feed_reply' end, new.post_id, feed_title(p), left(new.body, 200));
  end loop;
  return null;
end $$;
drop trigger if exists post_comments_notify_t on post_comments;
create trigger post_comments_notify_t after insert on post_comments for each row execute function notify_feed_comment();

-- Thả cảm xúc: chỉ báo chủ bài, chỉ lần đầu (đổi cảm xúc không báo lại)
create or replace function notify_feed_react() returns trigger language plpgsql security definer set search_path = public as $$
declare p posts;
begin
  select * into p from posts where id = new.post_id;
  if p.author is distinct from new.user_id then
    insert into notifications(space_id, user_id, actor, kind, feed_post_id, moment_title, body)
    values (new.space_id, p.author, new.user_id, 'feed_react', new.post_id, feed_title(p), new.kind);
  end if;
  return null;
end $$;
drop trigger if exists post_reactions_notify_t on post_reactions;
create trigger post_reactions_notify_t after insert on post_reactions for each row execute function notify_feed_react();

create or replace function notify_story() returns trigger language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  for r in select id from profiles where space_id = new.space_id and id <> new.author loop
    insert into notifications(space_id, user_id, actor, kind, story_id, moment_title, body)
    values (new.space_id, r, new.author, 'story', new.id, left(coalesce(nullif(btrim(new.body), ''), case new.kind when 'video' then 'Tin video' else 'Tin mới' end), 200), '');
  end loop;
  return null;
end $$;
drop trigger if exists stories_notify_t on stories;
create trigger stories_notify_t after insert on stories for each row execute function notify_story();

-- Thả cảm xúc vào tin: báo người đăng tin (lần đầu có cảm xúc, hoặc đổi sang cảm xúc khác)
create or replace function notify_story_react() returns trigger language plpgsql security definer set search_path = public as $$
declare s stories;
begin
  if new.reaction is null or (tg_op = 'UPDATE' and new.reaction is not distinct from old.reaction) then return null; end if;
  select * into s from stories where id = new.story_id;
  if s.author is distinct from new.viewer then
    insert into notifications(space_id, user_id, actor, kind, story_id, moment_title, body)
    values (new.space_id, s.author, new.viewer, 'story_react', new.story_id, left(coalesce(nullif(btrim(s.body), ''), 'tin của bạn'), 200), new.reaction);
  end if;
  return null;
end $$;
drop trigger if exists story_views_notify_t on story_views;
create trigger story_views_notify_t after insert or update of reaction on story_views for each row execute function notify_story_react();

revoke all on function notify_feed_post(), notify_feed_comment(), notify_feed_react(), notify_story(), notify_story_react() from public, anon, authenticated;

-- ============================================================
-- 6. Cài đặt thông báo đẩy: thêm nhóm "feed" (Bảng tin, Story, Reels)
-- ============================================================
alter table notif_prefs drop constraint if exists notif_prefs_groups;
alter table notif_prefs add constraint notif_prefs_groups check (off <@ array['chat','moments','fun','games','photobooth','love','anniv','feed']);

-- ============================================================
-- 7. home_summary (thay bản phase29): thêm số bài mới chưa xem và tin chưa xem của người kia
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
                  and not exists (select 1 from story_views v where v.story_id = s.id and v.viewer = auth.uid()))
  ) $$;
revoke all on function home_summary(date) from public, anon;
grant execute on function home_summary(date) to authenticated;
