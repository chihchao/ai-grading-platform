-- 冒險者公會的公告（SPEC 5.6）：教師發布，同課程成員閱讀。

-- 讓公告只能連到同一門課的任務
alter table public.assignments add constraint assignments_id_course_key unique (id, course_id);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 20000),
  pinned boolean not null default false,
  assignment_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 任務刪除後公告仍保留，只拿掉連結
  foreign key (assignment_id, course_id) references public.assignments (id, course_id) on delete set null (assignment_id)
);
create index announcements_course_idx on public.announcements (course_id, created_at desc);
create index announcements_assignment_idx on public.announcements (assignment_id) where assignment_id is not null;
create index announcements_created_by_idx on public.announcements (created_by);

-- 每位成員讀到哪個時間點為止的公告；空值代表還沒看過
alter table public.course_members add column announcements_read_at timestamptz;

-- 只能標記自己；時間只會往後，也不能超過現在（否則之後的新公告會被當成已讀）
create or replace function public.mark_announcements_read(p_course_id uuid, p_until timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.course_role(p_course_id) is null then
    raise exception '權限不足' using errcode = '42501';
  end if;
  update public.course_members
  set announcements_read_at = greatest(announcements_read_at, least(p_until, now()))
  where course_id = p_course_id and user_id = auth.uid();
end;
$$;

revoke all on public.announcements from public, anon, authenticated;
revoke execute on function public.mark_announcements_read(uuid, timestamptz) from public, anon, authenticated;
grant all on public.announcements to service_role;
grant execute on function public.mark_announcements_read(uuid, timestamptz) to authenticated, service_role;
grant select, delete on public.announcements to authenticated;
-- 發布時間由資料庫決定，發布者與所屬課程發布後不能改
grant insert (course_id, title, body, pinned, assignment_id, created_by) on public.announcements to authenticated;
grant update (title, body, pinned, assignment_id, updated_at) on public.announcements to authenticated;

alter table public.announcements enable row level security;
create policy announcements_select on public.announcements for select to authenticated
using (public.course_role(course_id) is not null);
create policy announcements_insert on public.announcements for insert to authenticated
with check (public.is_course_teacher(course_id) and created_by = (select auth.uid()));
create policy announcements_update on public.announcements for update to authenticated
using (public.is_course_teacher(course_id))
with check (public.is_course_teacher(course_id));
create policy announcements_delete on public.announcements for delete to authenticated
using (public.is_course_teacher(course_id));
