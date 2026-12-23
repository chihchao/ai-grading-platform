-- 冒險者公會的交流（SPEC 5.6）：同一門課的留言板，一層回覆。
-- 同學之間只能看到暱稱，所以兩張表都不直接開放讀寫，一律經由下面的函式；
-- 作者的真實姓名與 email 只在呼叫者是該課教師時才回傳。

alter table public.courses add column guild_talk_enabled boolean not null default true;
grant update (guild_talk_enabled) on public.courses to authenticated;
alter table public.assignments add column discussion_enabled boolean not null default true;
-- 讀到哪個時間點為止的新文章；空值代表還沒看過
alter table public.course_members add column guild_talk_read_at timestamptz;

create table public.guild_posts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 20000),
  assignment_id uuid,
  pinned boolean not null default false,
  locked boolean not null default false,
  hidden boolean not null default false,
  solved boolean not null default false,
  -- 已有回覆的文章刪除後只清空內容，保留底下的回覆
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  last_reply_at timestamptz not null default now(),
  -- 作者讀到哪個時間點為止的回覆
  author_read_at timestamptz not null default now(),
  -- 任務刪除後文章仍保留，只拿掉連結
  foreign key (assignment_id, course_id) references public.assignments (id, course_id) on delete set null (assignment_id)
);
create index guild_posts_course_idx on public.guild_posts (course_id, pinned desc, last_reply_at desc, id);
create index guild_posts_assignment_idx on public.guild_posts (assignment_id) where assignment_id is not null;
create index guild_posts_author_idx on public.guild_posts (author_id);

create table public.guild_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.guild_posts (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 20000),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index guild_replies_post_idx on public.guild_replies (post_id, created_at, id);
create index guild_replies_author_idx on public.guild_replies (author_id);

revoke all on public.guild_posts, public.guild_replies from public, anon, authenticated;
grant all on public.guild_posts, public.guild_replies to service_role;
-- 刻意不建 policy：即使日後誤開授權，也讀不到任何一列
alter table public.guild_posts enable row level security;
alter table public.guild_replies enable row level security;

-- ============================================================
-- 讀取
-- ============================================================

-- 目前使用者看得到的文章。誰看得到什麼都由這個函式決定，其他函式一律透過它判斷：
--   教師看得到全部；學生看不到已關閉的交流、已關閉討論的任務，以及別人被隱藏的文章。
create or replace function public.guild_talk_posts(
  p_course_id uuid,
  p_post_id uuid default null,
  p_assignment_id uuid default null,
  p_limit integer default 1,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  body text,
  nickname text,
  by_teacher boolean,
  is_mine boolean,
  real_name text,
  email text,
  assignment_id uuid,
  pinned boolean,
  locked boolean,
  hidden boolean,
  solved boolean,
  deleted boolean,
  created_at timestamptz,
  edited_at timestamptz,
  last_reply_at timestamptz,
  reply_count integer,
  unread_replies integer,
  is_new boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as materialized (
    select auth.uid() as uid,
           public.is_course_teacher(p_course_id) as teacher,
           (select m.guild_talk_read_at from public.course_members m
            where m.course_id = p_course_id and m.user_id = auth.uid()) as read_at
    where public.course_role(p_course_id) is not null
  ),
  page as (
    select p.*, me.uid, me.teacher, me.read_at, coalesce(p.author_id = me.uid, false) as mine
    from me
    join public.courses c on c.id = p_course_id
    join public.guild_posts p on p.course_id = c.id
    left join public.assignments a on a.id = p.assignment_id
    where (p_post_id is null or p.id = p_post_id)
      and (p_assignment_id is null or p.assignment_id = p_assignment_id)
      and (
        me.teacher
        or (c.guild_talk_enabled and coalesce(a.discussion_enabled, true) and (not p.hidden or p.author_id = me.uid))
      )
    order by p.pinned desc, p.last_reply_at desc, p.id
    limit least(p_limit, 100) offset p_offset
  )
  select p.id, p.title,
         -- 列表只需要開頭幾句
         case when p_post_id is null then left(p.body, 200) else p.body end,
         case when p.deleted_at is null then w.nickname end,
         p.deleted_at is null and coalesce(w.role in ('owner', 'teacher'), false),
         p.mine,
         case when p.teacher and p.deleted_at is null then w.display_name end,
         case when p.teacher and p.deleted_at is null then w.email end,
         p.assignment_id, p.pinned, p.locked, p.hidden, p.solved, p.deleted_at is not null,
         p.created_at, p.edited_at, p.last_reply_at,
         r.total::integer, r.unread::integer,
         not p.mine and p.deleted_at is null and p.created_at > coalesce(p.read_at, '-infinity')
  from page p
  left join lateral (
    select m.nickname, m.role, u.display_name, u.email::text as email
    from public.profiles u
    left join public.course_members m on m.course_id = p.course_id and m.user_id = u.id
    where u.id = p.author_id
  ) w on true
  cross join lateral (
    select count(*) as total,
           count(*) filter (where p.mine and p.deleted_at is null and g.author_id is distinct from p.uid and g.created_at > p.author_read_at) as unread
    from public.guild_replies g
    where g.post_id = p.id and not g.hidden
  ) r
  order by p.pinned desc, p.last_reply_at desc, p.id;
$$;

-- 一篇文章的回覆，由舊到新。被隱藏的回覆只有教師與回覆者自己看得到。
create or replace function public.guild_talk_replies(p_course_id uuid, p_post_id uuid)
returns table (
  id uuid,
  body text,
  nickname text,
  by_teacher boolean,
  is_mine boolean,
  real_name text,
  email text,
  hidden boolean,
  created_at timestamptz,
  edited_at timestamptz,
  is_new boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as materialized (
    select auth.uid() as uid, public.is_course_teacher(p_course_id) as teacher
  )
  select g.id, g.body, m.nickname, coalesce(m.role in ('owner', 'teacher'), false),
         coalesce(g.author_id = me.uid, false),
         case when me.teacher then u.display_name end,
         case when me.teacher then u.email::text end,
         g.hidden, g.created_at, g.edited_at,
         v.is_mine and not v.deleted and g.author_id is distinct from me.uid and g.created_at > p.author_read_at
  from me
  cross join public.guild_talk_posts(p_course_id, p_post_id) v
  join public.guild_posts p on p.id = v.id
  join public.guild_replies g on g.post_id = p.id
  left join public.profiles u on u.id = g.author_id
  left join public.course_members m on m.course_id = p.course_id and m.user_id = g.author_id
  where p_post_id is not null and (not g.hidden or me.teacher or g.author_id = me.uid)
  order by g.created_at, g.id;
$$;

-- 交流分頁的提示：回覆我的文章的未讀數量，以及有沒有其他新文章
create or replace function public.guild_talk_summary(p_course_id uuid)
returns table (unread_replies integer, has_new boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with me as materialized (
    select auth.uid() as uid, public.is_course_teacher(p_course_id) as teacher,
           (select m.guild_talk_read_at from public.course_members m
            where m.course_id = p_course_id and m.user_id = auth.uid()) as read_at
    where public.course_role(p_course_id) is not null
  ),
  visible as (
    select p.id, p.author_id, p.author_read_at, p.created_at, me.uid, me.read_at
    from me
    join public.courses c on c.id = p_course_id
    join public.guild_posts p on p.course_id = c.id
    left join public.assignments a on a.id = p.assignment_id
    where p.deleted_at is null
      and (
        me.teacher
        or (c.guild_talk_enabled and coalesce(a.discussion_enabled, true) and (not p.hidden or p.author_id = me.uid))
      )
  )
  select
    (select count(*)::integer from visible v
     join public.guild_replies g on g.post_id = v.id
     where v.author_id = v.uid and g.author_id is distinct from v.uid and not g.hidden and g.created_at > v.author_read_at),
    exists (select 1 from visible v
            where v.author_id is distinct from v.uid and v.created_at > coalesce(v.read_at, '-infinity'));
$$;

-- 任務面板顯示的討論數
create or replace function public.guild_talk_count(p_course_id uuid, p_assignment_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.guild_posts p
  join public.courses c on c.id = p.course_id
  join public.assignments a on a.id = p.assignment_id
  where p.course_id = p_course_id and p.assignment_id = p_assignment_id
    and not p.hidden and p.deleted_at is null
    and public.course_role(p_course_id) is not null
    and (public.is_course_teacher(p_course_id) or (c.guild_talk_enabled and a.discussion_enabled));
$$;

-- ============================================================
-- 內部函式（不開放呼叫）
-- ============================================================

-- 鎖住並取得一篇看得到的文章；鎖住才不會在刪除的同時又多出回覆
create or replace function public.guild_lock_post(p_post_id uuid)
returns public.guild_posts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts;
begin
  select * into v_post from public.guild_posts where id = p_post_id for update;
  if v_post.id is null or not exists (select 1 from public.guild_talk_posts(v_post.course_id, v_post.id)) then
    raise exception '找不到這篇文章，可能已經被刪除' using errcode = 'P0002';
  end if;
  return v_post;
end;
$$;

-- 發文與編輯共用：交流是否開放、相關任務是否可選
create or replace function public.guild_check_post(p_course_id uuid, p_assignment_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_teacher boolean := public.is_course_teacher(p_course_id);
begin
  if public.course_role(p_course_id) is null then
    raise exception '權限不足' using errcode = '42501';
  end if;
  if not v_teacher and not (select c.guild_talk_enabled from public.courses c where c.id = p_course_id) then
    raise exception '老師目前關閉了交流' using errcode = '42501';
  end if;
  if p_assignment_id is not null and not exists (
    select 1 from public.assignments a
    where a.id = p_assignment_id and a.course_id = p_course_id and (v_teacher or a.discussion_enabled)
  ) then
    raise exception '這個任務目前不能討論' using errcode = '42501';
  end if;
end;
$$;

-- 依看得見的回覆重算最後回覆時間
create or replace function public.guild_touch_post(p_post_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.guild_posts p
  set last_reply_at = coalesce(
    (select max(g.created_at) from public.guild_replies g where g.post_id = p.id and not g.hidden), p.created_at)
  where p.id = p_post_id;
$$;

-- ============================================================
-- 寫入
-- ============================================================

create or replace function public.guild_create_post(p_course_id uuid, p_title text, p_body text, p_assignment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.guild_check_post(p_course_id, p_assignment_id);
  insert into public.guild_posts (course_id, author_id, title, body, assignment_id)
  values (p_course_id, auth.uid(), trim(p_title), trim(p_body), p_assignment_id)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.guild_update_post(p_post_id uuid, p_title text, p_body text, p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post(p_post_id);
begin
  if v_post.author_id is distinct from auth.uid() or v_post.deleted_at is not null then
    raise exception '只能編輯自己的文章' using errcode = '42501';
  end if;
  if (v_post.locked or v_post.hidden) and not public.is_course_teacher(v_post.course_id) then
    raise exception '這篇文章已被老師鎖定或隱藏，不能編輯' using errcode = '42501';
  end if;
  perform public.guild_check_post(v_post.course_id, p_assignment_id);
  update public.guild_posts
  set title = trim(p_title), body = trim(p_body), assignment_id = p_assignment_id, edited_at = now()
  where id = p_post_id;
end;
$$;

create or replace function public.guild_delete_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post(p_post_id);
begin
  if v_post.author_id is distinct from auth.uid() then
    raise exception '只能刪除自己的文章' using errcode = '42501';
  end if;
  if exists (select 1 from public.guild_replies where post_id = p_post_id) then
    update public.guild_posts
    set title = '此文章已刪除', body = '', deleted_at = coalesce(deleted_at, now()), pinned = false, solved = false
    where id = p_post_id;
  else
    delete from public.guild_posts where id = p_post_id;
  end if;
end;
$$;

create or replace function public.guild_set_solved(p_post_id uuid, p_solved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post(p_post_id);
begin
  if v_post.deleted_at is not null
     or (v_post.author_id is distinct from auth.uid() and not public.is_course_teacher(v_post.course_id)) then
    raise exception '只有發文者或老師可以標記' using errcode = '42501';
  end if;
  update public.guild_posts set solved = p_solved where id = p_post_id;
end;
$$;

-- 教師管理；沒有要改的項目傳 null
create or replace function public.guild_moderate_post(
  p_post_id uuid, p_pinned boolean default null, p_locked boolean default null, p_hidden boolean default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post(p_post_id);
begin
  if not public.is_course_teacher(v_post.course_id) then
    raise exception '權限不足' using errcode = '42501';
  end if;
  update public.guild_posts
  set pinned = coalesce(p_pinned, pinned), locked = coalesce(p_locked, locked), hidden = coalesce(p_hidden, hidden)
  where id = p_post_id;
end;
$$;

create or replace function public.guild_create_reply(p_post_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post(p_post_id);
begin
  if v_post.deleted_at is not null or v_post.locked or (v_post.hidden and not public.is_course_teacher(v_post.course_id)) then
    raise exception '這篇文章已經不能回覆' using errcode = '42501';
  end if;
  -- 用實際時間而不是交易開始的時間：等待鎖定期間作者可能已經標記讀過
  insert into public.guild_replies (post_id, author_id, body, created_at)
  values (p_post_id, auth.uid(), trim(p_body), clock_timestamp());
  perform public.guild_touch_post(p_post_id);
end;
$$;

create or replace function public.guild_update_reply(p_reply_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post((select post_id from public.guild_replies where id = p_reply_id));
begin
  if (v_post.locked or v_post.hidden) and not public.is_course_teacher(v_post.course_id) then
    raise exception '這篇文章已被老師鎖定或隱藏，不能編輯' using errcode = '42501';
  end if;
  update public.guild_replies set body = trim(p_body), edited_at = now()
  where id = p_reply_id and author_id = auth.uid()
    and (not hidden or public.is_course_teacher(v_post.course_id));
  if not found then
    raise exception '只能編輯自己的回覆' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.guild_delete_reply(p_reply_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post((select post_id from public.guild_replies where id = p_reply_id));
begin
  delete from public.guild_replies where id = p_reply_id and author_id = auth.uid();
  if not found then
    raise exception '只能刪除自己的回覆' using errcode = '42501';
  end if;
  -- 已刪除的文章只為了保留回覆而存在，回覆都沒了就一起移除
  if v_post.deleted_at is not null and not exists (select 1 from public.guild_replies where post_id = v_post.id) then
    delete from public.guild_posts where id = v_post.id;
  else
    perform public.guild_touch_post(v_post.id);
  end if;
end;
$$;

create or replace function public.guild_hide_reply(p_reply_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.guild_posts := public.guild_lock_post((select post_id from public.guild_replies where id = p_reply_id));
begin
  if not public.is_course_teacher(v_post.course_id) then
    raise exception '權限不足' using errcode = '42501';
  end if;
  update public.guild_replies set hidden = p_hidden where id = p_reply_id;
  perform public.guild_touch_post(v_post.id);
end;
$$;

-- 已讀：只能標記自己；時間只會往後，也不能超過現在（與公告相同）
create or replace function public.guild_mark_talk_read(p_course_id uuid, p_until timestamptz)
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
  set guild_talk_read_at = greatest(guild_talk_read_at, least(p_until, now()))
  where course_id = p_course_id and user_id = auth.uid();
end;
$$;

create or replace function public.guild_mark_replies_read(p_post_id uuid, p_until timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.guild_lock_post(p_post_id);
  update public.guild_posts
  set author_read_at = greatest(author_read_at, least(p_until, now()))
  where id = p_post_id and author_id = auth.uid();
end;
$$;

-- ============================================================
-- API 授權
-- ============================================================
revoke execute on function
  public.guild_talk_posts(uuid, uuid, uuid, integer, integer), public.guild_talk_replies(uuid, uuid),
  public.guild_talk_summary(uuid), public.guild_talk_count(uuid, uuid),
  public.guild_lock_post(uuid), public.guild_check_post(uuid, uuid), public.guild_touch_post(uuid),
  public.guild_create_post(uuid, text, text, uuid), public.guild_update_post(uuid, text, text, uuid),
  public.guild_delete_post(uuid), public.guild_set_solved(uuid, boolean),
  public.guild_moderate_post(uuid, boolean, boolean, boolean),
  public.guild_create_reply(uuid, text), public.guild_update_reply(uuid, text),
  public.guild_delete_reply(uuid), public.guild_hide_reply(uuid, boolean),
  public.guild_mark_talk_read(uuid, timestamptz), public.guild_mark_replies_read(uuid, timestamptz)
from public, anon, authenticated;

grant execute on function
  public.guild_talk_posts(uuid, uuid, uuid, integer, integer), public.guild_talk_replies(uuid, uuid),
  public.guild_talk_summary(uuid), public.guild_talk_count(uuid, uuid),
  public.guild_create_post(uuid, text, text, uuid), public.guild_update_post(uuid, text, text, uuid),
  public.guild_delete_post(uuid), public.guild_set_solved(uuid, boolean),
  public.guild_moderate_post(uuid, boolean, boolean, boolean),
  public.guild_create_reply(uuid, text), public.guild_update_reply(uuid, text),
  public.guild_delete_reply(uuid), public.guild_hide_reply(uuid, boolean),
  public.guild_mark_talk_read(uuid, timestamptz), public.guild_mark_replies_read(uuid, timestamptz)
to authenticated, service_role;
