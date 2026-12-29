-- 執行程式輔助評分（SPEC 3.6）。只新增欄位、資料表與函式，舊版程式可以照常運作。

alter table public.assignments
  add column code_test_enabled boolean not null default false,
  -- function：呼叫函式比較回傳值；stdin：給標準輸入比較輸出
  add column code_test_mode text not null default 'function' check (code_test_mode in ('function', 'stdin')),
  -- 正確性占總分的百分比，其餘為 AI 評的品質
  add column code_test_weight integer not null default 70 check (code_test_weight between 0 and 100),
  -- [{ input, expected }]；不開放直接讀取，教師經由 assignment_code_tests() 讀
  add column code_tests jsonb not null default '[]'::jsonb
    check (jsonb_typeof(code_tests) = 'array' and jsonb_array_length(code_tests) <= 10);

-- code_tests 刻意不授權：學生看得到有沒有測試，看不到內容
grant select (code_test_enabled, code_test_mode, code_test_weight) on public.assignments to authenticated;

create function public.assignment_code_tests(p_assignment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select a.code_tests
  from public.assignments a
  where a.id = p_assignment_id and public.is_course_teacher(a.course_id);
$$;

revoke execute on function public.assignment_code_tests(uuid) from public, anon, authenticated;
grant execute on function public.assignment_code_tests(uuid) to authenticated, service_role;

alter table public.submissions
  -- null：任務沒有開啟，或還沒執行完
  add column code_test_status text check (code_test_status in ('verified', 'unverified')),
  -- 未驗證的原因
  add column code_test_note text,
  add column code_test_passed integer,
  add column code_test_total integer,
  -- 評分當時的比重，之後教師改任務設定不影響已評的分數說明
  add column code_test_weight integer,
  add column quality_score numeric,
  -- 執行呼叫逾時或核對不符的次數，到上限就標為未驗證
  add column code_test_attempts integer not null default 0;

-- 逐案例的輸入、預期與實際結果，只有課程教師能讀；由伺服器寫入
create table public.submission_test_results (
  submission_id uuid primary key references public.submissions (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  results jsonb not null,
  created_at timestamptz not null default now()
);
create index submission_test_results_course_idx on public.submission_test_results (course_id);

alter table public.submission_test_results enable row level security;
revoke all on public.submission_test_results from public, anon, authenticated;
grant all on public.submission_test_results to service_role;
grant select on public.submission_test_results to authenticated;
create policy submission_test_results_select on public.submission_test_results for select to authenticated
  using (public.is_course_teacher(course_id));
