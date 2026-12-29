-- 收回登入者直接讀取 assignments.rubric 的權限，評分標準一律經由 assignment_rubric() 讀取。
-- 欄位權限無法從整張表的授權裡扣掉，所以先收回整張表的 select，再逐欄開放 rubric 以外的欄位。
-- 之後在 assignments 新增欄位時，要另外 grant select (新欄位) 給 authenticated，畫面才讀得到。
revoke select on public.assignments from authenticated;
grant select (
  id, course_id, type, title, description, rubric_visible, max_score, competencies, xp_reward, difficulty,
  quest_type, is_active, battle_enabled, battle_difficulty, discussion_enabled, created_by, created_at, updated_at
) on public.assignments to authenticated;
