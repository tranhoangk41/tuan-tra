-- =====================================================================
--  AI NHẬN DIỆN BẤT THƯỜNG, CHẠY TRÊN MÁY TÍNH CÔNG TY
--  Cách dùng: Supabase > SQL Editor > New query > dán toàn bộ file này > Run
--  Chạy lại nhiều lần không sao. Không xóa, không sửa dữ liệu đang có.
--
--  Đường đi: điện thoại gửi ảnh thu nhỏ vào bảng ai_jobs -> máy công ty lấy về, AI xem
--  -> trả tên và loại bất thường -> điện thoại điền vào form. Ảnh bị xóa khỏi bảng ngay khi AI xem xong.
--  Máy công ty chỉ gọi ra ngoài, không mở cổng nào vào mạng công ty.
-- =====================================================================
create table if not exists public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  images text[] not null,                 -- ảnh JPEG dạng base64
  status text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'error')),
  title text,
  category_id bigint,
  created_at timestamptz not null default now()
);
create index if not exists ai_jobs_wait_idx on public.ai_jobs(created_at) where status = 'waiting';

-- Máy công ty: chỉ lưu dấu vết (sha256) của mã kết nối, không lưu mã
create table if not exists public.ai_worker (
  id int primary key default 1 check (id = 1),
  token_hash text not null,
  last_seen timestamptz
);
alter table public.ai_jobs enable row level security;
alter table public.ai_worker enable row level security;
revoke all on public.ai_jobs, public.ai_worker from anon, authenticated;

-- Quản lý tạo mã kết nối cho máy công ty. Tạo mã mới thì mã cũ hết tác dụng.
create or replace function public.ai_new_token() returns text
language plpgsql security definer set search_path = public as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into ai_worker (id, token_hash) values (1, encode(sha256(v::bytea), 'hex'))
  on conflict (id) do update set token_hash = excluded.token_hash, last_seen = null;
  return v;
end $$;

-- Điện thoại gửi ảnh nhờ AI xem
create or replace function public.ai_request(p_images text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare me profiles := (select x from profiles x where x.id = auth.uid()); v uuid;
begin
  if me.id is null or not me.active then raise exception 'Chưa đăng nhập'; end if;
  if not me.can_report and me.role <> 'admin' then raise exception 'Tài khoản chưa được cấp quyền báo bất thường'; end if;
  if coalesce(cardinality(p_images), 0) not between 1 and 3
     or exists (select 1 from unnest(p_images) s where s is null or length(s) > 1500000 or s !~ '^[A-Za-z0-9+/]+={0,2}$') then raise exception 'Ảnh không hợp lệ'; end if;
  delete from ai_jobs where created_at < now() - interval '5 minutes' or user_id = me.id; -- mỗi người một yêu cầu, yêu cầu cũ bỏ
  if not exists (select 1 from ai_worker where last_seen > now() - interval '40 seconds') then raise exception 'Máy AI ở công ty đang tắt'; end if;
  insert into ai_jobs (user_id, images) values (me.id, p_images) returning id into v;
  return v;
end $$;

-- Điện thoại hỏi kết quả; lấy xong thì xóa luôn yêu cầu
create or replace function public.ai_result(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare j ai_jobs;
begin
  select * into j from ai_jobs where id = p_id and user_id = auth.uid();
  if j.id is null then return jsonb_build_object('status', 'error'); end if;
  if j.status in ('done', 'error') then delete from ai_jobs where id = j.id; end if;
  return jsonb_build_object('status', j.status, 'title', coalesce(j.title, ''), 'category_id', j.category_id);
end $$;

create or replace function public.ai_check(p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from ai_worker where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then raise exception 'Mã kết nối không đúng'; end if;
  update ai_worker set last_seen = now() where last_seen is null or last_seen < now() - interval '10 seconds';
end $$;

-- Máy công ty lấy một việc (null nếu chưa có), kèm danh sách loại hiện tại
create or replace function public.ai_take(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare j ai_jobs;
begin
  perform ai_check(p_token);
  delete from ai_jobs where created_at < now() - interval '5 minutes';
  update ai_jobs set status = 'working'
  where id = (select id from ai_jobs where status = 'waiting' order by created_at limit 1 for update skip locked) returning * into j;
  if j.id is null then return null; end if;
  return jsonb_build_object('id', j.id, 'images', to_jsonb(j.images),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.id), '[]') from categories c));
end $$;

-- Máy công ty trả kết quả. Ảnh được xóa ngay ở bước này.
create or replace function public.ai_finish(p_token text, p_id uuid, p_ok boolean, p_title text, p_category_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform ai_check(p_token);
  update ai_jobs set images = '{}', status = case when p_ok then 'done' else 'error' end, title = left(trim(coalesce(p_title, '')), 120),
    category_id = (select id from categories where id = p_category_id)
  where id = p_id and status = 'working';
end $$;

revoke execute on function public.ai_new_token(), public.ai_check(text), public.ai_request(text[]), public.ai_result(uuid), public.ai_take(text), public.ai_finish(text, uuid, boolean, text, bigint) from public, anon, authenticated;
grant execute on function public.ai_request(text[]), public.ai_result(uuid) to authenticated;
grant execute on function public.ai_take(text), public.ai_finish(text, uuid, boolean, text, bigint) to anon;
