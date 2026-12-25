-- 教師手動改分（SPEC 3.5）與評分後刪檔（SPEC 3.3）。
-- 只新增欄位並更新函式內容，不刪除既有資料，舊版程式可以照常運作。

alter table public.submissions
  -- 有值時取代 ai_score 計入成績；AI 原分數保留，還原時清空這幾欄
  add column teacher_score numeric check (teacher_score >= 0),
  add column teacher_comment text not null default '' check (char_length(teacher_comment) <= 2000),
  add column teacher_graded_by uuid references public.profiles (id) on delete set null,
  add column teacher_graded_at timestamptz,
  -- files_deleted 表示檔案已不能使用；這一欄表示 Storage 裡的實體檔案還沒確定刪掉，要再試
  add column files_purge_pending boolean not null default false;

create index submissions_purge_idx on public.submissions (id) where files_purge_pending;

-- 欄位名稱沿用 ai_score（舊版程式還在讀），內容改為實際採計的分數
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
         s.assignment_id, s.attempt_number, coalesce(s.teacher_score, s.ai_score), s.competency_results
  from public.course_members m
  left join public.submissions s
    on s.course_id = m.course_id and s.user_id = m.user_id and s.status = 'GRADED'
  where m.course_id = p_course_id;
$$;

-- 卡住偵測：不再提供重新評分，所以逾時先自動放回佇列一次，再逾時才改為 FAILED 並標記刪檔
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
  set status = case when auto_retry_count < 1 then 'PENDING' else 'FAILED' end,
      auto_retry_count = auto_retry_count + 1,
      queued_at = now(),
      error_message = case when auto_retry_count < 1 then null else '評分逾時' end,
      files_deleted = files_deleted or auto_retry_count >= 1,
      files_purge_pending = files_purge_pending or auto_retry_count >= 1
  where status = 'GRADING' and grading_started_at < now() - interval '5 minutes';
  -- 上傳草稿與待刪檔案由伺服器端清除（要連 Storage 檔案一起刪，SQL 做不到）
  select count(*) into v_pending from public.submissions where status = 'PENDING';
  return v_pending;
end;
$$;
