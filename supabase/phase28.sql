-- phase28.sql · tdlove v2, giai đoạn 3: chạm "Nhớ em" (NEW-01) và tâm trạng hôm nay (NEW-03)
-- Chạy SAU phase27.sql. Chạy lại nhiều lần vẫn an toàn.

-- ============================================================
-- NEW-01: chạm "Nhớ em". Mỗi lần nhấn giữ trái tim là một dòng. Trình duyệt không ghi thẳng vào bảng,
-- chỉ gọi send_nudge(): hàm này ghi, đếm số lần hôm nay và quyết định có gửi thông báo đẩy không
-- (tối đa 1 thông báo mỗi 5 phút; các lần chạm sau gộp vào thông báo kế tiếp).
-- ============================================================
create table if not exists nudges(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces on delete cascade,
  sender uuid not null default auth.uid() references auth.users on delete cascade,
  pushed boolean not null default false,
  created_at timestamptz not null default now());
create index if not exists nudges_space_idx on nudges(space_id, created_at desc);
alter table nudges enable row level security;
drop policy if exists nu_r on nudges;
create policy nu_r on nudges for select using (space_id = my_space());
revoke insert, update, delete on nudges from authenticated, anon;
grant select on nudges to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'nudges') then
    alter publication supabase_realtime add table nudges;
  end if;
end $$;

-- Trả về { me: số lần mình chạm hôm nay, partner: số lần người kia chạm, push: có nên gửi thông báo không, pending: số lần gộp }
create or replace function send_nudge()
returns jsonb language plpgsql security definer set search_path = public as $$
declare sp uuid := my_space(); d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  last_push timestamptz; do_push boolean; pend int; me_n int; pa_n int;
begin
  if auth.uid() is null or sp is null then raise exception 'Bạn chưa vào Space nào'; end if;
  perform pg_advisory_xact_lock(hashtextextended('nudge:' || auth.uid()::text, 0));
  -- chống bấm liên tục: tối đa 60 lần một giờ
  if (select count(*) from nudges where sender = auth.uid() and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Chạm nhiều quá rồi, nghỉ tay một chút nha';
  end if;
  select max(created_at) into last_push from nudges where sender = auth.uid() and pushed;
  do_push := last_push is null or last_push < now() - interval '5 minutes';
  select count(*) into pend from nudges where sender = auth.uid() and not pushed and created_at >= coalesce(last_push, '-infinity');
  insert into nudges(space_id, sender, pushed) values (sp, auth.uid(), do_push);
  select count(*) filter (where sender = auth.uid()), count(*) filter (where sender <> auth.uid())
    into me_n, pa_n from nudges where space_id = sp and (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d;
  return jsonb_build_object('me', me_n, 'partner', pa_n, 'push', do_push, 'pending', pend + 1);
end $$;
revoke all on function send_nudge() from public, anon;
grant execute on function send_nudge() to authenticated;

-- ============================================================
-- NEW-03: tâm trạng hôm nay. Mỗi người một dòng mỗi ngày (giờ Việt Nam), sửa được trong ngày.
-- is_private = "Chỉ mình tôi": người kia không đọc được ở cơ sở dữ liệu (RLS), giống nhật ký riêng tư.
-- ============================================================
create table if not exists moods(
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  space_id uuid not null references spaces on delete cascade,
  day date not null,
  mood text not null check (mood in ('vui','yeu','binhthuong','met','buon','cangthang','gian','nho')),
  note text check (note is null or char_length(note) <= 80),
  is_private boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, day));
create index if not exists moods_space_idx on moods(space_id, day desc);
alter table moods enable row level security;
drop policy if exists mo_r on moods; drop policy if exists mo_i on moods; drop policy if exists mo_u on moods; drop policy if exists mo_d on moods;
create policy mo_r on moods for select using (space_id = my_space() and (not is_private or user_id = auth.uid()));
create policy mo_i on moods for insert with check (space_id = my_space() and user_id = auth.uid()
  and day between (now() at time zone 'Asia/Ho_Chi_Minh')::date - 1 and (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1);
create policy mo_u on moods for update using (user_id = auth.uid()) with check (user_id = auth.uid() and space_id = my_space()
  and day between (now() at time zone 'Asia/Ho_Chi_Minh')::date - 1 and (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1);
create policy mo_d on moods for delete using (user_id = auth.uid());
grant select, insert, update, delete on moods to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'moods') then
    alter publication supabase_realtime add table moods;
  end if;
end $$;
