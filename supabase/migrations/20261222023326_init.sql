-- AI 評分 RPG 平台：初始資料表、權限函式與 RLS 規則
-- 對應 SPEC.md 第 3、4、5 節。所有寫入評分結果的動作只由伺服器端（service role）執行。

-- ============================================================
-- 使用者資料（對應 auth.users）
-- ============================================================
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (email = lower(email)),
  display_name text,
  last_nickname text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 教師名單（SPEC 5.1）：第一位教師由環境變數指定，伺服器登入時寫入並標記 is_admin
-- ============================================================
create table public.teachers (
  email text primary key check (email = lower(email)),
  is_admin boolean not null default false,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now()
);

-- ============================================================
-- 課程與成員
-- ============================================================
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  term text not null default '' check (char_length(term) <= 50),
  join_code text not null unique check (join_code ~ '^[A-HJ-NP-Z2-9]{6,8}$'),
  join_enabled boolean not null default true,
  archived_at timestamptz,
  files_deleted_at timestamptz,
  mentor_persona text not null default '一位睿智、幽默又溫暖的老魔法師導師，稱呼學生為「年輕的冒險者」'
    check (char_length(mentor_persona) <= 300),
  leaderboard_enabled boolean not null default true,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.course_members (
  course_id uuid not null references public.courses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'teacher', 'student')),
  nickname text not null check (char_length(nickname) between 1 and 20),
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (course_id, user_id)
);
create index course_members_user_idx on public.course_members (user_id);

-- ============================================================
-- 任務（上傳型與測驗型共用，SPEC 第 4 節）
-- ============================================================
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  type text not null default 'upload' check (type in ('upload', 'quiz')),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  rubric text not null default '',
  max_score numeric not null default 100 check (max_score > 0 and max_score <= 1000),
  competencies jsonb not null default '[]'::jsonb,
  xp_reward integer not null default 100 check (xp_reward between 0 and 10000),
  difficulty integer not null default 1 check (difficulty between 1 and 5),
  quest_type text not null default 'main' check (quest_type in ('main', 'side')),
  is_active boolean not null default true,
  battle_enabled boolean not null default true,
  battle_difficulty text not null default 'normal' check (battle_difficulty in ('easy', 'normal', 'hard')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assignments_course_idx on public.assignments (course_id);

-- ============================================================
-- 上傳型任務的繳交（SPEC 3.3）
-- 狀態：UPLOADING（檔案上傳中，未送出）→ PENDING → GRADING → GRADED / FAILED
-- ============================================================
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  attempt_number integer not null,
  text_content text not null default '' check (char_length(text_content) <= 50000),
  status text not null default 'UPLOADING'
    check (status in ('UPLOADING', 'PENDING', 'GRADING', 'GRADED', 'FAILED')),
  auto_retry_count integer not null default 0,
  ai_score numeric,
  ai_reasoning text,
  ai_feedback text,
  competency_results jsonb not null default '[]'::jsonb,
  mentor_comment text,
  xp_earned integer,
  model_used text,
  error_message text,
  files_deleted boolean not null default false,
  submitted_at timestamptz not null default now(),
  queued_at timestamptz,
  grading_started_at timestamptz,
  graded_at timestamptz,
  unique (assignment_id, user_id, attempt_number)
);
create index submissions_course_idx on public.submissions (course_id);
create index submissions_user_idx on public.submissions (user_id, course_id);
create index submissions_status_idx on public.submissions (status) where status in ('PENDING', 'GRADING');

create table public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  original_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at timestamptz not null default now()
);
create index submission_files_submission_idx on public.submission_files (submission_id);

-- ============================================================
-- 測驗型任務（SPEC 第 4 節；介面在第三階段實作，資料表先建好）
-- 學生不能直接讀這些表：正確答案只在伺服器端使用。
-- ============================================================
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  kind text not null check (kind in ('single', 'multiple', 'true_false', 'short')),
  prompt text not null,
  image_path text,
  options jsonb not null default '[]'::jsonb,
  correct_answer jsonb,
  reference_answer text,
  points numeric not null default 1 check (points > 0),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index quiz_questions_assignment_idx on public.quiz_questions (assignment_id);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  attempt_number integer not null,
  question_order jsonb not null default '[]'::jsonb,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed', 'defeated', 'abandoned')),
  score numeric,
  competency_results jsonb not null default '[]'::jsonb,
  xp_earned integer,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (assignment_id, user_id, attempt_number)
);

create table public.quiz_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.quiz_attempts (id) on delete cascade,
  question_id uuid not null references public.quiz_questions (id) on delete cascade,
  answer jsonb,
  is_correct boolean not null,
  points_earned numeric not null default 0,
  ai_feedback text,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

-- ============================================================
-- 權限函式（SPEC 5.3：所有 RLS 與 Storage 規則共用）
-- ============================================================

-- 目前使用者在這門課的角色；已移出或（學生看）已封存的課程回傳 null
create or replace function public.course_role(p_course_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.course_members m
  join public.courses c on c.id = m.course_id
  where m.course_id = p_course_id
    and m.user_id = auth.uid()
    and m.removed_at is null
    and (c.archived_at is null or m.role in ('owner', 'teacher'));
$$;

create or replace function public.is_course_teacher(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.course_role(p_course_id) in ('owner', 'teacher'), false);
$$;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.teachers t
    where t.email = lower(auth.jwt() ->> 'email')
  );
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.teachers t
    where t.email = lower(auth.jwt() ->> 'email') and t.is_admin
  );
$$;

-- 預設暱稱：上一次用過的暱稱，否則 email 前三字加 ***（沿用原專案）
create or replace function public.default_nickname(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    nullif(p.last_nickname, ''),
    left(split_part(p.email::text, '@', 1), 3) || '***'
  )
  from public.profiles p
  where p.id = p_user_id;
$$;

-- 產生全平台唯一的課程代碼：6 碼，避開 0/O、1/I/L
create or replace function public.generate_join_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  candidate text;
  i integer;
begin
  loop
    candidate := '';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.courses where join_code = candidate);
  end loop;
  return candidate;
end;
$$;

-- ============================================================
-- 課程操作 RPC（多步驟、需檢查權限的動作集中在這裡）
-- ============================================================

create or replace function public.create_course(p_name text, p_term text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course_id uuid;
begin
  if auth.uid() is null or not public.is_teacher() then
    raise exception '只有教師名單上的人可以建立課程' using errcode = '42501';
  end if;
  insert into public.courses (name, term, join_code, created_by)
  values (trim(p_name), trim(coalesce(p_term, '')), public.generate_join_code(), auth.uid())
  returning id into v_course_id;
  insert into public.course_members (course_id, user_id, role, nickname)
  values (v_course_id, auth.uid(), 'owner', public.default_nickname(auth.uid()));
  return v_course_id;
end;
$$;

create or replace function public.join_course(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course public.courses%rowtype;
  v_member public.course_members%rowtype;
begin
  if auth.uid() is null then
    raise exception '請先登入' using errcode = '42501';
  end if;
  select * into v_course from public.courses
  where join_code = upper(trim(p_code));
  if not found or v_course.archived_at is not null or not v_course.join_enabled then
    raise exception '找不到這個課程代碼，或課程目前沒有開放加入' using errcode = 'P0002';
  end if;
  select * into v_member from public.course_members
  where course_id = v_course.id and user_id = auth.uid();
  if found then
    if v_member.removed_at is not null then
      raise exception '你已被教師移出這門課程，請聯絡教師' using errcode = '42501';
    end if;
    return v_course.id;
  end if;
  insert into public.course_members (course_id, user_id, role, nickname)
  values (v_course.id, auth.uid(), 'student', public.default_nickname(auth.uid()));
  return v_course.id;
end;
$$;

create or replace function public.regenerate_join_code(p_course_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not public.is_course_teacher(p_course_id) then
    raise exception '權限不足' using errcode = '42501';
  end if;
  v_code := public.generate_join_code();
  update public.courses set join_code = v_code where id = p_course_id;
  return v_code;
end;
$$;

create or replace function public.set_nickname(p_course_id uuid, p_nickname text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick text := regexp_replace(trim(coalesce(p_nickname, '')), '[\r\n\t]', ' ', 'g');
begin
  if char_length(v_nick) not between 1 and 20 then
    raise exception '暱稱請輸入 1 到 20 個字' using errcode = '22023';
  end if;
  if public.course_role(p_course_id) is null then
    raise exception '權限不足' using errcode = '42501';
  end if;
  update public.course_members set nickname = v_nick
  where course_id = p_course_id and user_id = auth.uid();
  update public.profiles set last_nickname = v_nick where id = auth.uid();
end;
$$;

-- 協同教師：只有建課教師（owner）能增減，且對象必須在教師名單、已登入過平台
create or replace function public.add_co_teacher(p_course_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if public.course_role(p_course_id) is distinct from 'owner' then
    raise exception '只有建課教師可以加入協同教師' using errcode = '42501';
  end if;
  if not exists (select 1 from public.teachers where email = lower(trim(p_email))) then
    raise exception '這個 email 不在教師名單上' using errcode = 'P0002';
  end if;
  select id into v_user_id from public.profiles where email = lower(trim(p_email));
  if v_user_id is null then
    raise exception '這位教師還沒有登入過平台，請對方先登入一次' using errcode = 'P0002';
  end if;
  insert into public.course_members (course_id, user_id, role, nickname)
  values (p_course_id, v_user_id, 'teacher', public.default_nickname(v_user_id))
  on conflict (course_id, user_id) do update
    set role = case when public.course_members.role = 'owner' then 'owner' else 'teacher' end,
        removed_at = null;
end;
$$;

create or replace function public.remove_co_teacher(p_course_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.course_role(p_course_id) is distinct from 'owner' then
    raise exception '只有建課教師可以移除協同教師' using errcode = '42501';
  end if;
  delete from public.course_members
  where course_id = p_course_id and user_id = p_user_id and role = 'teacher';
end;
$$;

-- 只有教師能移出 / 恢復學生；紀錄保留（SPEC 5.1）
create or replace function public.set_student_removed(p_course_id uuid, p_user_id uuid, p_removed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_course_teacher(p_course_id) then
    raise exception '權限不足' using errcode = '42501';
  end if;
  update public.course_members
  set removed_at = case when p_removed then now() else null end
  where course_id = p_course_id and user_id = p_user_id and role = 'student';
end;
$$;

-- ============================================================
-- 評分佇列（SPEC 3.3：限制併發、卡住偵測）。只給 service role 呼叫。
-- ============================================================

-- 取出下一份等待評分的繳交並標為 GRADING；同時評分數達上限時回傳空
create or replace function public.claim_next_submission(p_max_concurrency integer)
returns setof public.submissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active integer;
begin
  -- 以 advisory lock 讓併發計數與領取在同一時間只有一個程序在做
  perform pg_advisory_xact_lock(hashtext('claim_next_submission'));
  select count(*) into v_active from public.submissions
  where status = 'GRADING' and grading_started_at > now() - interval '5 minutes';
  if v_active >= p_max_concurrency then
    return;
  end if;
  return query
  update public.submissions s
  set status = 'GRADING', grading_started_at = now(), error_message = null
  where s.id = (
    select id from public.submissions
    where status = 'PENDING'
    order by queued_at nulls first, submitted_at
    limit 1
    for update skip locked
  )
  returning s.*;
end;
$$;

-- 卡住偵測：GRADING 超過 5 分鐘改為 FAILED；回傳仍在排隊的數量
create or replace function public.recover_stale_submissions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending integer;
begin
  update public.submissions
  set status = 'FAILED',
      error_message = '評分逾時，請按「重新評分」再試一次'
  where status = 'GRADING' and grading_started_at < now() - interval '5 minutes';
  -- 過期的上傳草稿由伺服器端清除（要連 Storage 檔案一起刪，SQL 做不到）
  select count(*) into v_pending from public.submissions where status = 'PENDING';
  return v_pending;
end;
$$;

-- 排行榜與教師後台需要的跨學生資料：只給 service role，伺服器算完只回傳排行欄位
create or replace function public.course_graded_submissions(p_course_id uuid)
returns table (
  user_id uuid,
  nickname text,
  role text,
  removed boolean,
  assignment_id uuid,
  attempt_number integer,
  ai_score numeric,
  competency_results jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.nickname, m.role, m.removed_at is not null,
         s.assignment_id, s.attempt_number, s.ai_score, s.competency_results
  from public.course_members m
  left join public.submissions s
    on s.course_id = m.course_id and s.user_id = m.user_id and s.status = 'GRADED'
  where m.course_id = p_course_id;
$$;

-- ============================================================
-- API 授權：明確列出每個角色能做的事，不依賴 Supabase 的預設授權。
-- 看得到哪些「列」再由下面的 RLS 決定。未登入者（anon）什麼都不能碰。
-- ============================================================
revoke all on all tables in schema public from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on public.profiles, public.courses, public.course_members, public.submissions,
  public.submission_files, public.quiz_attempts, public.quiz_answers to authenticated;
grant select, insert, delete on public.teachers to authenticated;
grant select, insert, update, delete on public.assignments, public.quiz_questions to authenticated;
-- 課程只開放設定頁會用到的欄位；代碼與建立者只能由函式或伺服器更動
grant update (name, term, join_enabled, archived_at, mentor_persona, leaderboard_enabled)
  on public.courses to authenticated;

grant execute on function
  public.course_role(uuid), public.is_course_teacher(uuid), public.is_teacher(), public.is_platform_admin(),
  public.create_course(text, text), public.join_course(text), public.regenerate_join_code(uuid),
  public.set_nickname(uuid, text), public.add_co_teacher(uuid, text), public.remove_co_teacher(uuid, uuid),
  public.set_student_removed(uuid, uuid, boolean)
to authenticated;

-- ============================================================
-- RLS
-- ============================================================
alter table public.profiles enable row level security;
alter table public.teachers enable row level security;
alter table public.courses enable row level security;
alter table public.course_members enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_files enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.quiz_answers enable row level security;

-- profiles：自己，或同課程的教師看得到（後台顯示學生 email）
create policy profiles_select on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1 from public.course_members m
    where m.user_id = profiles.id and public.is_course_teacher(m.course_id)
  )
);

-- teachers：教師看得到名單；只有平台管理員能增減（管理員本身由伺服器寫入）
create policy teachers_select on public.teachers for select to authenticated
using (public.is_teacher());
create policy teachers_insert on public.teachers for insert to authenticated
with check (public.is_platform_admin() and not is_admin);
create policy teachers_delete on public.teachers for delete to authenticated
using (public.is_platform_admin() and not is_admin);

-- courses：成員看得到（學生看不到已封存課程，由 course_role 處理）；教師可改設定
create policy courses_select on public.courses for select to authenticated
using (public.course_role(id) is not null);
create policy courses_update on public.courses for update to authenticated
using (public.is_course_teacher(id))
with check (public.is_course_teacher(id));

-- course_members：學生只看得到自己那一列；教師看得到全班
create policy members_select on public.course_members for select to authenticated
using (
  (user_id = (select auth.uid()) and public.course_role(course_id) is not null)
  or public.is_course_teacher(course_id)
);

-- assignments：成員看得到；教師可增改刪
create policy assignments_select on public.assignments for select to authenticated
using (public.course_role(course_id) is not null);
create policy assignments_insert on public.assignments for insert to authenticated
with check (public.is_course_teacher(course_id));
create policy assignments_update on public.assignments for update to authenticated
using (public.is_course_teacher(course_id))
with check (public.is_course_teacher(course_id));
create policy assignments_delete on public.assignments for delete to authenticated
using (public.is_course_teacher(course_id));

-- submissions：自己的或該課教師；新增只能替自己、課程可見時（狀態欄位由伺服器維護）
create policy submissions_select on public.submissions for select to authenticated
using (
  (user_id = (select auth.uid()) and public.course_role(course_id) is not null)
  or public.is_course_teacher(course_id)
);

create policy submission_files_select on public.submission_files for select to authenticated
using (
  (user_id = (select auth.uid()) and public.course_role(course_id) is not null)
  or public.is_course_teacher(course_id)
);

-- 測驗：學生不直接讀寫（第三階段由伺服器處理），教師可管理題目、看作答
create policy quiz_questions_teacher on public.quiz_questions for all to authenticated
using (public.is_course_teacher(course_id))
with check (public.is_course_teacher(course_id));
create policy quiz_attempts_select on public.quiz_attempts for select to authenticated
using (
  (user_id = (select auth.uid()) and public.course_role(course_id) is not null)
  or public.is_course_teacher(course_id)
);
create policy quiz_answers_teacher on public.quiz_answers for select to authenticated
using (
  exists (
    select 1 from public.quiz_attempts a
    where a.id = quiz_answers.attempt_id and public.is_course_teacher(a.course_id)
  )
);

-- ============================================================
-- Storage：私有 bucket，路徑為 {course_id}/{user_id}/{submission_id}/{檔名}
-- 上傳一律由伺服器簽發的簽名網址進行，所以這裡只開放讀取。
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('submissions', 'submissions', false, 10485760)
on conflict (id) do nothing;

create policy submission_objects_select on storage.objects for select to authenticated
using (
  bucket_id = 'submissions'
  and (
    (
      (storage.foldername(name))[2] = (select auth.uid())::text
      and public.course_role(((storage.foldername(name))[1])::uuid) is not null
    )
    or public.is_course_teacher(((storage.foldername(name))[1])::uuid)
  )
);

-- ============================================================
-- Realtime：繳交頁訂閱自己那筆繳交的狀態變化（RLS 同樣適用）
-- ============================================================
alter publication supabase_realtime add table public.submissions;
