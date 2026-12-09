-- Төслийн хяналт — Supabase өгөгдлийн сан
-- Supabase → SQL Editor дээр бүтнээр нь нэг удаа ажиллуулна. Дахин ажиллуулахад аюулгүй.
--
-- Бүтэц: хэрэглэгч бүрд нэг мөр (app_state) — програмын бүх өгөгдөл JSON хэлбэрээр.
-- rev талбар нь хоёр төхөөрөмж зэрэг засварлахад нэг нь нөгөөгөө дарж бичихээс сэргийлнэ.
-- app_state_history нь өмнөх хувилбаруудыг хадгална (15 минутад нэг, мөн төсөл/уулзалт
-- устгагдах бүрт) — алдаатай өөрчлөлтийг програмын Тохиргоо хэсгээс буцааж сэргээнэ.
-- Row Level Security: хэрэглэгч зөвхөн өөрийн мөрийг харж, өөрчилнө.

create table if not exists public.app_state (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.app_state_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  rev bigint not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists app_state_history_user_idx on public.app_state_history (user_id, created_at desc);

alter table public.app_state enable row level security;
alter table public.app_state_history enable row level security;

revoke all on public.app_state, public.app_state_history from anon;
grant select, insert, update on public.app_state to authenticated;
grant select on public.app_state_history to authenticated;

drop policy if exists "app_state: own row read" on public.app_state;
drop policy if exists "app_state: own row insert" on public.app_state;
drop policy if exists "app_state: own row update" on public.app_state;
drop policy if exists "app_state_history: own rows read" on public.app_state_history;

create policy "app_state: own row read" on public.app_state
  for select to authenticated using (user_id = (select auth.uid()));
create policy "app_state: own row insert" on public.app_state
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "app_state: own row update" on public.app_state
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "app_state_history: own rows read" on public.app_state_history
  for select to authenticated using (user_id = (select auth.uid()));

-- Хадгалах: p_rev нь клиентийн мэдэх сүүлийн хувилбар. Сервер дээрх rev өөр бол -1 буцаана
-- (өөр төхөөрөмж түрүүлж хадгалсан гэсэн үг), амжилттай бол шинэ rev.
create or replace function public.save_state(p_data jsonb, p_rev bigint)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_rev bigint;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid data' using errcode = '22023';
  end if;
  if coalesce(p_rev, 0) = 0 then
    insert into public.app_state (user_id, data, rev)
    values (uid, p_data, 1)
    on conflict (user_id) do nothing
    returning rev into new_rev;
  else
    update public.app_state
       set data = p_data, rev = rev + 1, updated_at = now()
     where user_id = uid and rev = p_rev
    returning rev into new_rev;
  end if;
  return coalesce(new_rev, -1);
end;
$$;

-- Өмнөх хувилбарыг түүхэнд хадгалах (дотоод хэрэглээ)
create or replace function public.app_state_keep(p_user uuid, p_rev bigint, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.app_state_history (user_id, rev, data) values (p_user, p_rev, p_data);
  delete from public.app_state_history h
   where h.user_id = p_user
     and h.id not in (
       select x.id from public.app_state_history x
        where x.user_id = p_user
        order by x.created_at desc
        limit 300
     );
end;
$$;

create or replace function public.app_state_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_at timestamptz;
begin
  select max(h.created_at) into last_at from public.app_state_history h where h.user_id = old.user_id;
  if last_at is null
     or last_at < now() - interval '15 minutes'
     or jsonb_array_length(coalesce(new.data -> 'projects', '[]'::jsonb)) < jsonb_array_length(coalesce(old.data -> 'projects', '[]'::jsonb))
     or jsonb_array_length(coalesce(new.data -> 'meetings', '[]'::jsonb)) < jsonb_array_length(coalesce(old.data -> 'meetings', '[]'::jsonb))
  then
    perform public.app_state_keep(old.user_id, old.rev, old.data);
  end if;
  return new;
end;
$$;

drop trigger if exists app_state_snapshot on public.app_state;
create trigger app_state_snapshot
  before update on public.app_state
  for each row execute function public.app_state_snapshot();

-- Хувилбарыг түүхэнд нэмэх: p_data өгвөл тэр өгөгдлийг (жишээ нь энэ хөтчийн хуулбар),
-- өгөхгүй бол сервер дээрх одоогийн хувилбарыг. Дарж бичихээс өмнө дуудна.
drop function if exists public.snapshot_state();
create or replace function public.snapshot_state(p_data jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s public.app_state;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_data is not null then
    if jsonb_typeof(p_data) <> 'object' then
      raise exception 'invalid data' using errcode = '22023';
    end if;
    perform public.app_state_keep(uid, 0, p_data);
    return;
  end if;
  select * into s from public.app_state where user_id = uid;
  if found then
    perform public.app_state_keep(s.user_id, s.rev, s.data);
  end if;
end;
$$;

-- Хадгалагдсан хувилбаруудын жагсаалт (өгөгдөлгүйгээр, зөвхөн тоо)
create or replace function public.list_versions()
returns table (id bigint, rev bigint, created_at timestamptz, projects int, meetings int, tasks int)
language sql
stable
security invoker
set search_path = ''
as $$
  select h.id, h.rev, h.created_at,
         jsonb_array_length(coalesce(h.data -> 'projects', '[]'::jsonb)),
         jsonb_array_length(coalesce(h.data -> 'meetings', '[]'::jsonb)),
         jsonb_array_length(coalesce(h.data -> 'tasks', '[]'::jsonb))
    from public.app_state_history h
   where h.user_id = auth.uid()
   order by h.created_at desc
   limit 60;
$$;

revoke all on function public.save_state(jsonb, bigint) from public, anon;
revoke all on function public.app_state_keep(uuid, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.app_state_snapshot() from public, anon, authenticated;
revoke all on function public.snapshot_state(jsonb) from public, anon;
revoke all on function public.list_versions() from public, anon;
grant execute on function public.save_state(jsonb, bigint) to authenticated;
grant execute on function public.snapshot_state(jsonb) to authenticated;
grant execute on function public.list_versions() to authenticated;
