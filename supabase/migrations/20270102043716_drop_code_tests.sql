-- 移除「執行程式輔助評分」的資料庫結構（SPEC 3.6），反向還原 20261229143622_code_tests.sql。
-- 程式已在 PR 21 停止使用。會刪除測試案例、逐案例的測試結果與相關評分欄位，無法復原。
-- 刻意不用 cascade：如果還有其他物件依賴它們，就讓 migration 失敗，不要連帶刪除。

-- 權限政策與索引隨資料表一起刪除
drop table public.submission_test_results;

drop function public.assignment_code_tests(uuid);

alter table public.submissions
  drop column code_test_status,
  drop column code_test_note,
  drop column code_test_passed,
  drop column code_test_total,
  drop column code_test_weight,
  drop column quality_score,
  drop column code_test_attempts;

alter table public.assignments
  drop column code_test_enabled,
  drop column code_test_mode,
  drop column code_test_weight,
  drop column code_tests;
