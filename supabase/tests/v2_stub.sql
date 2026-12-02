-- Môi trường giả lập cho các migration v2 (phase27 trở đi). Chạy SAU phase25_stub.sql.
-- Thêm tối thiểu các bảng mà home_summary và các tính năng v2 đọc tới, đúng cột và RLS như migration gốc
-- (phase2: plans, phase3: special_dates, phase7/phase8_trc: diary_entries + on_this_day, phase12: capsules,
--  phase13: clips, phase24: games).
-- Cách chạy: xem README, mục "Kiểm thử SQL của v2".

do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;

create table plans(id uuid primary key default gen_random_uuid(), space_id uuid not null, name text not null,
  status text not null default 'Ý tưởng', start_date date, end_date date, created_at timestamptz default now());
alter table plans enable row level security;
create policy pl_all on plans for all using (space_id=my_space()) with check (space_id=my_space());

create table special_dates(id uuid primary key default gen_random_uuid(), space_id uuid not null, name text not null, on_date date not null, yearly boolean default true);
alter table special_dates enable row level security;
create policy sd_all on special_dates for all using (space_id=my_space()) with check (space_id=my_space());

create table diary_entries(id uuid primary key default gen_random_uuid(), space_id uuid not null, author uuid default auth.uid(),
  title text, body text, entry_date date default current_date, is_private boolean not null default false, created_at timestamptz default now());
alter table diary_entries enable row level security;
create policy de_r on diary_entries for select using (space_id=my_space() and (not is_private or author=auth.uid()));
create policy de_i on diary_entries for insert with check (space_id=my_space() and author=auth.uid());

create function on_this_day(d date)
returns table(kind text, id uuid, space_id uuid, title text, day date, author uuid, is_private boolean)
language sql stable security invoker set search_path = public as $$
  select 'diary'::text, e.id, e.space_id, coalesce(nullif(trim(e.title),''), 'Nhật ký'), e.entry_date, e.author, e.is_private
    from diary_entries e
   where e.entry_date is not null and extract(month from e.entry_date) = extract(month from d)
     and extract(day from e.entry_date) = extract(day from d) and extract(year from e.entry_date) < extract(year from d)
  union all
  select 'moment'::text, m.id, m.space_id, m.title, m.taken_on, null::uuid, false
    from moments m
   where m.deleted_at is null and extract(month from m.taken_on) = extract(month from d)
     and extract(day from m.taken_on) = extract(day from d) and extract(year from m.taken_on) < extract(year from d)
  order by 5 desc $$;
grant execute on function on_this_day(date) to authenticated;

create table capsules(id uuid primary key default gen_random_uuid(), space_id uuid not null, author uuid not null default auth.uid(),
  teaser text, unlock_at timestamptz not null, opened_at timestamptz, created_at timestamptz default now());
alter table capsules enable row level security;
create policy cp_r on capsules for select using (space_id=my_space());

create table clips(id uuid primary key default gen_random_uuid(), space_id uuid not null, sender uuid not null default auth.uid(),
  url text, seen_at timestamptz, created_at timestamptz default now());
alter table clips enable row level security;
create policy cl_r on clips for select using (space_id=my_space());

create table games(id uuid primary key default gen_random_uuid(), space_id uuid not null, kind text, status text not null default 'playing',
  waiting uuid[] not null default '{}', created_at timestamptz default now());
alter table games enable row level security;
create policy gm_r on games for select using (space_id=my_space());

-- phase25 (rút gọn đủ dùng): bảng thông báo
create table if not exists notifications(id uuid primary key default gen_random_uuid(), user_id uuid not null, space_id uuid,
  kind text not null, actor uuid, moment_id uuid, moment_title text, body text, read_at timestamptz, created_at timestamptz default now());

-- cho phase30 (tổng kết, tìm kiếm, huy hiệu)
alter table moments add column if not exists lat double precision, add column if not exists lng double precision;
alter table games add column if not exists winner uuid;
create table if not exists media(id uuid primary key default gen_random_uuid(), moment_id uuid not null references moments(id) on delete cascade, space_id uuid not null, kind text not null default 'image', path text not null default 'x');
alter table media enable row level security; create policy md_r on media for select using (space_id=my_space());
create table if not exists moment_hearts(moment_id uuid not null references moments(id) on delete cascade, user_id uuid not null default auth.uid(), space_id uuid not null, primary key(moment_id, user_id));
alter table moment_hearts enable row level security; create policy mh_r on moment_hearts for select using (space_id=my_space());
create table if not exists food_spins(id uuid primary key default gen_random_uuid(), space_id uuid not null, name text not null, spun_by uuid default auth.uid(), created_at timestamptz default now());
alter table food_spins enable row level security; create policy fs_r on food_spins for select using (space_id=my_space());
create table if not exists wishlist_places(id uuid primary key default gen_random_uuid(), space_id uuid not null, name text not null, area text, dish text, price text, link text, created_at timestamptz default now());
alter table wishlist_places enable row level security; create policy wl_all on wishlist_places for all using (space_id=my_space()) with check (space_id=my_space());
alter table plans add column if not exists area text;
-- phase4: profiles chỉ sửa được tên và ảnh
alter table profiles add column if not exists avatar_url text;
revoke update on profiles from authenticated; grant update (display_name, avatar_url) on profiles to authenticated;
