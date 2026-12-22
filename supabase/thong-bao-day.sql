-- =====================================================================
--  THÔNG BÁO ĐẨY VỀ ĐIỆN THOẠI
--  Cách dùng: Supabase > SQL Editor > New query > dán toàn bộ file này > Run
--  Chạy lại nhiều lần không sao. Không xóa, không sửa dữ liệu đang có.
--
--  Đường đi: có dòng mới trong bảng notifications -> gọi hàm "push"
--  -> hàm lấy các thông báo chưa đẩy và gửi về từng máy đã bật thông báo.
-- =====================================================================
create extension if not exists pg_net;

-- Mỗi dòng là một điện thoại / trình duyệt đã bật thông báo
create table if not exists public.push_subscriptions (
  endpoint text primary key,           -- địa chỉ nhận do Google / Apple cấp cho máy đó
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  desk boolean not null default false, -- true: bật ở trang quản lý trên máy tính
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

-- Cặp khóa gửi thông báo, hàm "push" tự tạo ở lần chạy đầu. Chỉ máy chủ đọc được.
create table if not exists public.push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null
);
alter table public.push_subscriptions enable row level security;
alter table public.push_keys enable row level security;
revoke all on public.push_subscriptions, public.push_keys from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions, public.push_keys to service_role;

-- Thông báo cũ coi như đã đẩy, chỉ đẩy thông báo mới
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'pushed') then
    alter table public.notifications add column pushed boolean not null default true;
    alter table public.notifications alter column pushed set default false;
  end if;
end $$;
create index if not exists notifications_push_idx on public.notifications(id) where not pushed;

-- Bật thông báo cho máy đang dùng. Máy đổi người đăng nhập thì chuyển sang người mới.
create or replace function public.push_on(p_endpoint text, p_p256dh text, p_auth text, p_desk boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and active) then raise exception 'Chưa đăng nhập'; end if;
  -- Chỉ nhận địa chỉ của Google, Apple, Mozilla, Microsoft
  if p_endpoint !~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then
    raise exception 'Trình duyệt này chưa hỗ trợ thông báo';
  end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth, desk) values (p_endpoint, auth.uid(), p_p256dh, p_auth, p_desk)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, desk = excluded.desk;
end $$;

-- Tắt thông báo ở máy đang dùng (khi đăng xuất)
create or replace function public.push_off(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Quản lý xem ai đã bật thông báo
create or replace function public.push_users() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct user_id from push_subscriptions where is_admin();
$$;

-- Hàm "push" gọi: lấy các thông báo chưa đẩy và đánh dấu luôn, nên gọi trùng cũng không gửi hai lần
create or replace function public.push_take() returns table (incident_id bigint, message text, endpoint text, p256dh text, auth text, desk boolean)
language sql security definer set search_path = public as $$
  with t as (
    update notifications n set pushed = true
    where n.id in (select id from notifications where not pushed order by id limit 200 for update skip locked)
    returning n.user_id, n.incident_id, n.message, n.created_at
  )
  select t.incident_id, t.message, s.endpoint, s.p256dh, s.auth, s.desk
  from t join push_subscriptions s on s.user_id = t.user_id join profiles p on p.id = t.user_id
  where p.active and t.created_at > now() - interval '1 hour';
$$;

-- Có thông báo mới thì gọi hàm "push" (chạy ngầm, lỗi cũng không ảnh hưởng việc báo bất thường)
create or replace function public.push_call() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from push_subscriptions) then
    perform net.http_post(url := 'https://ujeqfgceijkxypgzkbdc.supabase.co/functions/v1/push', body := '{"action":"send"}'::jsonb);
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each statement execute function public.push_call();

revoke execute on function public.push_on(text, text, text, boolean), public.push_off(text), public.push_users(), public.push_take(), public.push_call() from public, anon, authenticated;
grant execute on function public.push_on(text, text, text, boolean), public.push_off(text), public.push_users() to authenticated;
grant execute on function public.push_take() to service_role;
