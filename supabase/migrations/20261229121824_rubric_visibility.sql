-- 評分標準預設不給學生看，由教師在每個任務決定是否公開。
-- 舊版程式仍會直接讀 assignments.rubric，所以這裡先不收回欄位權限；
-- 新版程式上線後，再用下一個 migration 收回 authenticated 對 rubric 欄位的 select。
alter table public.assignments add column rubric_visible boolean not null default false;

-- 教師一律讀得到；學生只有在教師公開時讀得到，否則回傳 null
create function public.assignment_rubric(p_assignment_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.rubric
  from public.assignments a
  where a.id = p_assignment_id
    and (
      public.is_course_teacher(a.course_id)
      or (a.rubric_visible and public.course_role(a.course_id) is not null)
    );
$$;

revoke execute on function public.assignment_rubric(uuid) from public, anon, authenticated;
grant execute on function public.assignment_rubric(uuid) to authenticated, service_role;
