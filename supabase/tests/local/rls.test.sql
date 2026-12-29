-- RLS 與 RPC 權限測試（SPEC 6：學生讀不到別人的繳交與檔案、看不到已封存課程…）
-- 執行方式：scripts/test-db.sh（會建立暫時的本機 Postgres、套用 migration 後跑這個檔案）
\set ON_ERROR_STOP 1
\set QUIET 1

create or replace function pg_temp.act_as(p_uid uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'email', p_email, 'role', 'authenticated')::text, false);
  execute 'set role authenticated';
end $$;

create or replace function pg_temp.as_service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', false);
end $$;

create or replace function pg_temp.check(p_ok boolean, p_name text) returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FAIL: %', p_name; end if;
  raise notice 'ok - %', p_name;
end $$;

-- 預期會失敗的語句
create or replace function pg_temp.check_fails(p_sql text, p_name text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok - % (%)', p_name, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % 應該要失敗', p_name;
end $$;

grant execute on all functions in schema pg_temp to authenticated;

-- ---------- 準備使用者 ----------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@school.edu', '{"full_name":"管理員老師"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'teacher2@school.edu', '{}'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@gmail.com', '{}'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@gmail.com', '{}');
select pg_temp.check((select count(*) from public.profiles) = 4, '登入時自動建立 profiles');
select pg_temp.check((select display_name from public.profiles where email = 'admin@school.edu') = '管理員老師', 'profiles 帶入 Google 名稱');

-- 第一位教師由伺服器以 service role 寫入（對應 FIRST_TEACHER_EMAIL）
insert into public.teachers (email, is_admin) values ('admin@school.edu', true);

\set A1 '''00000000-0000-0000-0000-0000000000a1'''
\set A2 '''00000000-0000-0000-0000-0000000000a2'''
\set B1 '''00000000-0000-0000-0000-0000000000b1'''
\set B2 '''00000000-0000-0000-0000-0000000000b2'''

-- ---------- 教師名單 ----------
select pg_temp.act_as(:A1, 'admin@school.edu');
insert into public.teachers (email, added_by) values ('teacher2@school.edu', :A1);
select pg_temp.check((select count(*) from public.teachers) = 2, '管理員可以加入教師');
select pg_temp.check_fails($$insert into public.teachers (email, is_admin) values ('x@x.com', true)$$, '不能新增另一位管理員');

select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check_fails($$insert into public.teachers (email) values ('evil@x.com')$$, '一般教師不能增減教師');
select pg_temp.check((select count(*) from public.teachers) = 2, '一般教師看得到名單');

select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.teachers) = 0, '學生看不到教師名單');
select pg_temp.check_fails($$select public.create_course('偷建的課', '')$$, '學生不能建立課程');

-- ---------- 建課與加入 ----------
select pg_temp.act_as(:A1, 'admin@school.edu');
select public.create_course('自然科學', '114 上') as course_id \gset
select pg_temp.check((select join_code ~ '^[A-HJ-NP-Z2-9]{6}$' from public.courses where id = :'course_id'), '課程代碼 6 碼且避開易混字元');
select pg_temp.check((select role from public.course_members where course_id = :'course_id' and user_id = :A1) = 'owner', '建課者成為 owner');
select join_code from public.courses where id = :'course_id' \gset

select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.courses) = 0, '加入前看不到課程');
select pg_temp.check(public.join_course(lower(:'join_code')) = :'course_id', '學生用代碼加入（不分大小寫）');
select pg_temp.check((select count(*) from public.courses) = 1, '加入後看得到課程');
select pg_temp.check((select nickname from public.course_members where user_id = :B1) = 'stu***', '預設暱稱是 email 前三字加 ***');
select pg_temp.check_fails($$select public.join_course('ZZZZZZ')$$, '錯誤代碼不能加入');

select pg_temp.act_as(:B2, 'student2@gmail.com');
select public.join_course(:'join_code');
select pg_temp.check((select count(*) from public.course_members) = 1, '學生只看得到自己的成員資料');

-- ---------- 協同教師 ----------
select pg_temp.act_as(:A1, 'admin@school.edu');
select pg_temp.check_fails(format($$select public.add_co_teacher(%L, 'student1@gmail.com')$$, :'course_id'), '不在教師名單上的人不能當協同教師');
select public.add_co_teacher(:'course_id', ' Teacher2@School.edu ');

select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check(public.is_course_teacher(:'course_id'), '協同教師有教師權限');
select pg_temp.check((select count(*) from public.course_members where course_id = :'course_id') = 4, '協同教師看得到全班');
select pg_temp.check_fails(format($$select public.remove_co_teacher(%L, %L)$$, :'course_id', :A2), '協同教師不能增減協同教師');
select pg_temp.check(public.regenerate_join_code(:'course_id') <> :'join_code', '協同教師可以重新產生代碼');
select join_code as new_code from public.courses where id = :'course_id' \gset

-- ---------- 任務與繳交 ----------
insert into public.assignments (course_id, title, rubric, competencies)
values (:'course_id', '觀察記錄', '說明清楚', '[{"name":"觀察力","weight":2}]')
returning id as asg_id \gset

select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check_fails(format($$insert into public.assignments (course_id, title) values (%L, 'x')$$, :'course_id'), '學生不能新增任務');
select pg_temp.check((select count(*) from public.assignments) = 1, '學生看得到任務');
select pg_temp.check((select not rubric_visible from public.assignments where id = :'asg_id'), '評分標準預設不公開');
select pg_temp.check(public.assignment_rubric(:'asg_id') is null, '學生讀不到未公開的評分標準');
select pg_temp.check_fails($$select rubric from public.assignments$$, '學生不能直接讀評分標準欄位');
update public.assignments set rubric_visible = true where id = :'asg_id';
select pg_temp.check(public.assignment_rubric(:'asg_id') is null, '學生不能自行公開評分標準');
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check(public.assignment_rubric(:'asg_id') = '說明清楚', '教師讀得到未公開的評分標準');
update public.assignments set rubric = '說明清楚、有條理' where id = :'asg_id';
select pg_temp.check(public.assignment_rubric(:'asg_id') = '說明清楚、有條理', '教師仍可以修改評分標準');
update public.assignments set rubric = '說明清楚' where id = :'asg_id';
select pg_temp.check((
  select array_agg(attname::text order by attname) = array['code_tests', 'rubric'] from pg_attribute
  where attrelid = 'public.assignments'::regclass and attnum > 0 and not attisdropped
    and not has_column_privilege('authenticated', attrelid, attnum, 'select')
), '任務只有評分標準與測試案例不能直接讀（新增欄位要記得授權）');
select pg_temp.check(not (select code_test_enabled from public.assignments where id = :'asg_id'), '執行程式輔助評分預設關閉');
update public.assignments set code_test_enabled = true, code_tests = '[{"input":"f(1)","expected":"1"}]' where id = :'asg_id';
select pg_temp.check(public.assignment_code_tests(:'asg_id') -> 0 ->> 'expected' = '1', '教師可以設定並讀取測試案例');
select pg_temp.check_fails(format($$update public.assignments set code_tests = (select jsonb_agg(g) from generate_series(1, 11) g) where id = %L$$, :'asg_id'), '測試案例最多 10 個');
update public.assignments set rubric_visible = true where id = :'asg_id';
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check(public.assignment_rubric(:'asg_id') = '說明清楚', '公開後學生讀得到評分標準');
select pg_temp.check(public.assignment_code_tests(:'asg_id') is null, '學生讀不到測試案例');
select pg_temp.check_fails($$select code_tests from public.assignments$$, '學生不能直接讀測試案例欄位');
select pg_temp.check((select code_test_enabled from public.assignments where id = :'asg_id'), '學生看得到任務會執行程式');
select pg_temp.check_fails(
  format($$insert into public.submissions (assignment_id, course_id, user_id, attempt_number) values (%L, %L, %L, 1)$$, :'asg_id', :'course_id', :B1),
  '學生不能直接寫入繳交（由伺服器建立）'
);

select pg_temp.as_service();
insert into public.submissions (assignment_id, course_id, user_id, attempt_number, status, ai_score, text_content)
values (:'asg_id', :'course_id', :B1, 1, 'GRADED', 60, '學生一的作答'),
       (:'asg_id', :'course_id', :B2, 1, 'GRADED', 90, '學生二的作答');
select id as b1_sub from public.submissions where user_id = :B1 \gset
insert into public.submission_test_results (submission_id, course_id, results)
values (:'b1_sub', :'course_id', '[{"input":"f(1)","expected":"1","actual":"2"}]');
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.submission_test_results) = 0, '學生讀不到逐案例的測試結果（自己的也不行）');
select pg_temp.check_fails(format($$insert into public.submission_test_results values (%L, %L, '[]')$$, :'b1_sub', :'course_id'), '學生不能寫入測試結果');
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check((select count(*) from public.submission_test_results) = 1, '課程教師讀得到逐案例的測試結果');
select pg_temp.check_fails($$update public.submission_test_results set results = '[]'$$, '教師不能修改測試結果');
select pg_temp.as_service();
insert into public.submission_files (submission_id, course_id, user_id, storage_path, original_name, mime_type, size_bytes)
select id, course_id, user_id, course_id || '/' || user_id || '/' || id || '/1-a.pdf', 'a.pdf', 'application/pdf', 100
from public.submissions;
insert into storage.objects (bucket_id, name) select 'submissions', storage_path from public.submission_files;
insert into public.quiz_questions (assignment_id, course_id, kind, prompt, correct_answer)
values (:'asg_id', :'course_id', 'single', '題目', '"A"');

select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.submissions) = 1, '學生只讀得到自己的繳交');
select pg_temp.check((select count(*) from public.submission_files) = 1, '學生只讀得到自己的檔案紀錄');
select pg_temp.check((select count(*) from storage.objects) = 1, 'Storage：學生只讀得到自己的檔案');
select pg_temp.check((select count(*) from public.quiz_questions) = 0, '學生讀不到測驗題目與正確答案');
select pg_temp.check_fails($$update public.submissions set ai_score = 100$$, '學生更新分數會直接被拒絕');
select pg_temp.check_fails($$update public.submissions set teacher_score = 100$$, '學生不能寫入教師分數');
select pg_temp.check_fails($$select * from public.course_graded_submissions('00000000-0000-0000-0000-000000000000')$$, '學生不能呼叫跨學生的成績函式');
select pg_temp.check_fails($$select * from public.claim_next_submission(1)$$, '學生不能操作評分佇列');
update public.courses set name = 'hack';
select pg_temp.check_fails($$update public.courses set created_by = auth.uid()$$, '課程建立者欄位不能經由 API 更動');

select pg_temp.as_service();
select pg_temp.check((select ai_score from public.submissions where id = :'b1_sub') = 60, '學生不能改自己的分數');
select pg_temp.check((select name from public.courses where id = :'course_id') = '自然科學', '學生不能改課程設定');

select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check((select count(*) from public.submissions) = 2, '教師讀得到全班繳交');
select pg_temp.check((select count(*) from storage.objects) = 2, 'Storage：教師讀得到全班檔案');
select pg_temp.check((select count(*) from public.profiles) = 4, '教師看得到學生 email');

select pg_temp.check_fails($$update public.submissions set teacher_score = 100$$, '教師改分只能經由伺服器，不能直接寫資料表');

-- ---------- 教師改分 ----------
select pg_temp.as_service();
select pg_temp.check_fails(format($$update public.submissions set teacher_score = -1 where id = %L$$, :'b1_sub'), '教師分數不能是負數');
update public.submissions set teacher_score = 0 where id = :'b1_sub';
select pg_temp.check((select ai_score from public.course_graded_submissions(:'course_id') where user_id = :B1) = 0, '成績彙整採計教師分數（包括 0 分）');
select pg_temp.check((select ai_score from public.course_graded_submissions(:'course_id') where user_id = :B2) = 90, '沒有改分時採計 AI 分數');
update public.submissions set teacher_score = null where id = :'b1_sub';
select pg_temp.check((select ai_score from public.course_graded_submissions(:'course_id') where user_id = :B1) = 60, '還原後採計 AI 分數');

-- ---------- 評分逾時 ----------
update public.submissions set status = 'GRADING', grading_started_at = now() - interval '6 minutes' where id = :'b1_sub';
select pg_temp.check(public.recover_stale_submissions() = 1, '第一次逾時自動放回佇列');
select pg_temp.check((select status = 'PENDING' and not files_deleted from public.submissions where id = :'b1_sub'), '放回佇列時檔案還留著');
update public.submissions set status = 'GRADING', grading_started_at = now() - interval '6 minutes' where id = :'b1_sub';
select public.recover_stale_submissions();
select pg_temp.check((select status = 'FAILED' and files_deleted and files_purge_pending from public.submissions where id = :'b1_sub'), '再次逾時就失敗並標記刪檔');
update public.submissions set status = 'GRADED', files_deleted = false, files_purge_pending = false where id = :'b1_sub';

-- ---------- 封存 ----------
select pg_temp.act_as(:A1, 'admin@school.edu');
update public.courses set archived_at = now() where id = :'course_id';

select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.courses) = 0, '封存後學生看不到課程');
select pg_temp.check((select count(*) from public.assignments) = 0, '封存後學生看不到任務');
select pg_temp.check(public.assignment_rubric(:'asg_id') is null, '封存後學生讀不到評分標準');
select pg_temp.check((select count(*) from public.submissions) = 0, '封存後學生看不到成績與回饋');
select pg_temp.check((select count(*) from storage.objects) = 0, '封存後學生讀不到檔案');
select pg_temp.check_fails(format($$select public.join_course(%L)$$, :'new_code'), '封存後不能用代碼加入');

select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check((select count(*) from public.courses) = 1, '封存後教師仍看得到');

select pg_temp.act_as(:A1, 'admin@school.edu');
update public.courses set archived_at = null where id = :'course_id';

-- ---------- 移出學生 ----------
select public.set_student_removed(:'course_id', :B1, true);
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.courses) = 0, '被移出後看不到課程');
select pg_temp.check_fails(format($$select public.join_course(%L)$$, :'new_code'), '被移出後不能自行重新加入');
select pg_temp.as_service();
select pg_temp.check((select count(*) from public.submissions where user_id = :B1) = 1, '移出後繳交紀錄保留');
select pg_temp.act_as(:A1, 'admin@school.edu');
select public.set_student_removed(:'course_id', :B1, false);
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.submissions) = 1, '恢復後紀錄回來');

-- ---------- 暱稱 ----------
select public.set_nickname(:'course_id', '小明');
select pg_temp.check((select nickname from public.course_members where user_id = :B1) = '小明', '可以改自己在課程的暱稱');
select pg_temp.check_fails(format($$select public.set_nickname(%L, '')$$, :'course_id'), '暱稱不能空白');
select pg_temp.act_as(:A1, 'admin@school.edu');
select public.create_course('第二門課', '') as course2 \gset
select join_code as code2 from public.courses where id = :'course2' \gset
select pg_temp.act_as(:B1, 'student1@gmail.com');
select public.join_course(:'code2');
select pg_temp.check((select nickname from public.course_members where course_id = :'course2' and user_id = :B1) = '小明', '新課程預設帶入上一次的暱稱');

-- ---------- 評分佇列 ----------
select pg_temp.as_service();
insert into public.submissions (assignment_id, course_id, user_id, attempt_number, status, queued_at)
values (:'asg_id', :'course_id', :B1, 2, 'PENDING', now() - interval '2 minutes'),
       (:'asg_id', :'course_id', :B2, 2, 'PENDING', now() - interval '1 minute');
select pg_temp.check((select count(*) from public.claim_next_submission(1)) = 1, '佇列：領到一份');
select pg_temp.check((select user_id from public.submissions where status = 'GRADING') = :B1, '佇列：先進先出');
select pg_temp.check((select count(*) from public.claim_next_submission(1)) = 0, '佇列：達到併發上限就不再領');
select pg_temp.check((select count(*) from public.claim_next_submission(2)) = 1, '佇列：上限提高後可再領');
update public.submissions set grading_started_at = now() - interval '6 minutes', auto_retry_count = 1 where user_id = :B1 and attempt_number = 2;
select pg_temp.check(public.recover_stale_submissions() = 0, '卡住偵測回傳排隊數量');
select pg_temp.check((select status from public.submissions where user_id = :B1 and attempt_number = 2) = 'FAILED', '已重試過又卡住超過 5 分鐘改為 FAILED');

-- ---------- 平台設定 ----------
update public.platform_settings set grading_model = 'gemini-test';
select pg_temp.check_fails($$insert into public.platform_settings default values$$, '平台設定只能有一列');
select pg_temp.check_fails($$update public.platform_settings set grading_model = 'a/../b'$$, '模型名稱格式不對會被拒絕');
select pg_temp.act_as(:A1, 'admin@school.edu');
select pg_temp.check((select grading_model from public.platform_settings) = 'gemini-test', '管理員看得到平台設定');
select pg_temp.check_fails($$update public.platform_settings set grading_model = 'x'$$, '管理員也不能繞過伺服器直接改模型');
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check((select count(*) from public.platform_settings) = 0, '一般教師看不到平台設定');
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.platform_settings) = 0, '學生看不到平台設定');
select pg_temp.as_service();

-- ---------- 公告 ----------
select pg_temp.act_as(:A2, 'teacher2@school.edu');
insert into public.announcements (course_id, title, body, assignment_id, created_by)
values (:'course_id', '期中考範圍', '第一到三章', :'asg_id', :A2) returning id as ann_id \gset
select pg_temp.check((select count(*) from public.announcements) = 1, '協同教師可以發布公告');
select pg_temp.check_fails(
  format($$insert into public.announcements (course_id, title, created_by) values (%L, 'x', %L)$$, :'course_id', :A1),
  '不能用別人的名義發布公告'
);
select pg_temp.check_fails(
  format($$insert into public.announcements (course_id, title, created_by) values (%L, 'x', %L)$$, :'course2', :A2),
  '不能在別人的課程發布公告'
);
select pg_temp.check_fails(
  format($$insert into public.announcements (course_id, title, created_by, created_at) values (%L, 'x', %L, now() + interval '1 day')$$, :'course_id', :A2),
  '不能自訂公告的發布時間'
);
select pg_temp.act_as(:A1, 'admin@school.edu');
select pg_temp.check_fails(
  format($$insert into public.announcements (course_id, title, created_by, assignment_id) values (%L, 'x', %L, %L)$$, :'course2', :A1, :'asg_id'),
  '公告不能連到其他課程的任務'
);

select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select title from public.announcements) = '期中考範圍', '學生看得到公告');
select pg_temp.check_fails(
  format($$insert into public.announcements (course_id, title, created_by) values (%L, 'x', %L)$$, :'course_id', :B1),
  '學生不能發布公告'
);
update public.announcements set title = 'hack';
delete from public.announcements;
select pg_temp.check((select title from public.announcements) = '期中考範圍', '學生不能修改或刪除公告');
select public.mark_announcements_read(:'course_id', now() + interval '1 day');
select pg_temp.check((select announcements_read_at <= now() from public.course_members where course_id = :'course_id'), '已讀時間不會超過現在');
select public.mark_announcements_read(:'course_id', now() - interval '1 day');
select pg_temp.check((select announcements_read_at > now() - interval '1 hour' from public.course_members where course_id = :'course_id'), '已讀時間不會倒退');
select pg_temp.check((select announcements_read_at is null from public.course_members where course_id = :'course2'), '已讀只影響該門課');
select pg_temp.check_fails($$update public.course_members set announcements_read_at = null$$, '學生不能直接改成員資料');

select pg_temp.act_as(:B2, 'student2@gmail.com');
select pg_temp.check((select announcements_read_at is null from public.course_members where course_id = :'course_id'), '別人已讀不影響自己');
select pg_temp.check_fails(format($$select public.mark_announcements_read(%L, now())$$, :'course2'), '不是成員不能標記已讀');

select pg_temp.act_as(:A1, 'admin@school.edu');
update public.courses set archived_at = now() where id = :'course_id';
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.announcements) = 0, '封存後學生看不到公告');
select pg_temp.act_as(:A1, 'admin@school.edu');
update public.courses set archived_at = null where id = :'course_id';

select pg_temp.as_service();
insert into public.assignments (course_id, title) values (:'course_id', '暫時的任務') returning id as tmp_asg \gset
update public.announcements set assignment_id = :'tmp_asg' where id = :'ann_id';
delete from public.assignments where id = :'tmp_asg';
select pg_temp.check((select assignment_id is null and course_id = :'course_id' from public.announcements where id = :'ann_id'), '任務刪除後公告保留，只拿掉連結');

-- ---------- 公會交流 ----------
select pg_temp.act_as(:B1, 'student1@gmail.com');
select public.guild_create_post(:'course_id', ' 水怎麼量？ ', '卡在第二步', :'asg_id') as post_id \gset
select pg_temp.check((select title = '水怎麼量？' and is_mine and nickname = '小明' and not by_teacher from public.guild_talk_posts(:'course_id', :'post_id')), '學生可以發文');
select pg_temp.check((select real_name is null and email is null from public.guild_talk_posts(:'course_id', :'post_id')), '學生拿不到真實身分');
select pg_temp.check_fails($$select * from public.guild_posts$$, '不能直接讀文章資料表（含作者編號）');
select pg_temp.check_fails($$select * from public.guild_replies$$, '不能直接讀回覆資料表');
select pg_temp.check_fails(format($$select public.guild_lock_post(%L)$$, :'post_id'), '不能呼叫內部函式');
select pg_temp.check_fails(format($$select public.guild_create_post(%L, 'x', '', %L)$$, :'course2', :'asg_id'), '文章不能連到其他課程的任務');
select pg_temp.check_fails(format($$select public.guild_create_post(%L, '  ', '', null)$$, :'course_id'), '標題不能空白');
select pg_temp.check_fails(format($$select public.guild_moderate_post(%L, true)$$, :'post_id'), '學生不能置頂');

select pg_temp.act_as(:B2, 'student2@gmail.com');
select pg_temp.check((select has_new and unread_replies = 0 from public.guild_talk_summary(:'course_id')), '同學的新文章會提示');
select public.guild_mark_talk_read(:'course_id', now() + interval '1 day');
select pg_temp.check((select not has_new from public.guild_talk_summary(:'course_id')), '看過列表後不再提示新文章');
select pg_temp.check((select not is_mine and nickname = '小明' and real_name is null and email is null from public.guild_talk_posts(:'course_id', :'post_id')), '同學只看得到暱稱');
select pg_temp.check_fails(format($$select public.guild_update_post(%L, 'hack', '', null)$$, :'post_id'), '不能編輯別人的文章');
select pg_temp.check_fails(format($$select public.guild_delete_post(%L)$$, :'post_id'), '不能刪除別人的文章');
select pg_temp.check_fails(format($$select public.guild_set_solved(%L, true)$$, :'post_id'), '不能替別人標記已解決');
select public.guild_create_reply(:'post_id', '用量筒');
select id as reply_id from public.guild_talk_replies(:'course_id', :'post_id') \gset
select pg_temp.check((select count(*) from public.guild_talk_posts(:'course2', null, null, 50)) = 0, '不是成員讀不到文章');
select pg_temp.check_fails(format($$select public.guild_create_post(%L, 'x', '', null)$$, :'course2'), '不是成員不能發文');
select pg_temp.check((select count(*) from public.guild_talk_replies(:'course2', :'post_id')) = 0, '不能借其他課程編號讀回覆');

select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select unread_replies = 1 from public.guild_talk_summary(:'course_id')), '有人回覆我的文章時會計數');
select pg_temp.check((select is_new and nickname = 'stu***' and real_name is null and email is null from public.guild_talk_replies(:'course_id', :'post_id')), '回覆者也只顯示暱稱');
select pg_temp.check_fails(format($$select public.guild_update_reply(%L, 'hack')$$, :'reply_id'), '不能編輯別人的回覆');
select pg_temp.check_fails(format($$select public.guild_delete_reply(%L)$$, :'reply_id'), '不能刪除別人的回覆');
select pg_temp.check_fails(format($$select public.guild_hide_reply(%L, true)$$, :'reply_id'), '學生不能隱藏回覆');
select public.guild_mark_replies_read(:'post_id', now());
select pg_temp.check((select unread_replies = 0 from public.guild_talk_summary(:'course_id')), '看過回覆後歸零');
select public.guild_create_reply(:'post_id', '謝謝');
select pg_temp.check((select unread_replies = 0 from public.guild_talk_summary(:'course_id')), '自己的回覆不算未讀');
select public.guild_set_solved(:'post_id', true);
select pg_temp.check((select solved and reply_count = 2 from public.guild_talk_posts(:'course_id', :'post_id')), '發文者可以標記已解決');
select pg_temp.check(public.guild_talk_count(:'course_id', :'asg_id') = 1, '任務的討論數');

-- 教師管理
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check((select email = 'student1@gmail.com' from public.guild_talk_posts(:'course_id', :'post_id')), '教師看得到發文者的真實身分');
select pg_temp.check((select bool_and(email is not null) from public.guild_talk_replies(:'course_id', :'post_id')), '教師看得到回覆者的真實身分');
select public.guild_hide_reply(:'reply_id', true);
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.guild_talk_replies(:'course_id', :'post_id')) = 1, '被隱藏的回覆同學看不到');
select pg_temp.act_as(:B2, 'student2@gmail.com');
select pg_temp.check((select count(*) from public.guild_talk_replies(:'course_id', :'post_id') where hidden and is_mine) = 1, '回覆者知道自己的回覆被隱藏');
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select public.guild_hide_reply(:'reply_id', false);
select public.guild_moderate_post(:'post_id', p_locked => true);
select pg_temp.check_fails(format($$select public.guild_create_reply(%L, 'x')$$, :'post_id'), '鎖定後不能回覆');
select public.guild_moderate_post(:'post_id', p_hidden => true);
select pg_temp.check((select locked and hidden and not pinned from public.guild_talk_posts(:'course_id', :'post_id')), '管理項目互不影響');
select pg_temp.act_as(:B2, 'student2@gmail.com');
select pg_temp.check((select count(*) from public.guild_talk_posts(:'course_id', null, null, 50)) = 0, '被隱藏的文章同學看不到');
select pg_temp.check((select count(*) from public.guild_talk_replies(:'course_id', :'post_id')) = 0, '被隱藏的文章底下的回覆也看不到');
select pg_temp.check_fails(format($$select public.guild_delete_reply(%L)$$, :'reply_id'), '看不到的文章不能操作');
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select hidden from public.guild_talk_posts(:'course_id', :'post_id')), '發文者知道自己的文章被隱藏');
select pg_temp.check_fails(format($$select public.guild_update_post(%L, 'x', '', null)$$, :'post_id'), '被鎖定或隱藏後不能編輯');
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select public.guild_moderate_post(:'post_id', p_locked => false, p_hidden => false);

-- 關閉個別任務的討論、關閉整門課的交流
update public.assignments set discussion_enabled = false where id = :'asg_id';
select pg_temp.check((select count(*) from public.guild_talk_posts(:'course_id', :'post_id')) = 1, '關閉任務討論後教師仍看得到');
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.guild_talk_posts(:'course_id', :'post_id')) = 0, '關閉任務討論後學生看不到該任務的文章');
select pg_temp.check_fails(format($$select public.guild_create_post(%L, 'x', '', %L)$$, :'course_id', :'asg_id'), '關閉任務討論後不能發文');
select pg_temp.check(public.guild_talk_count(:'course_id', :'asg_id') = 0, '關閉任務討論後不顯示討論數');
update public.courses set guild_talk_enabled = false;
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select pg_temp.check((select guild_talk_enabled from public.courses where id = :'course_id'), '學生不能關閉交流');
update public.assignments set discussion_enabled = true where id = :'asg_id';
update public.courses set guild_talk_enabled = false where id = :'course_id';
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.guild_talk_posts(:'course_id', null, null, 50)) = 0, '關閉交流後學生看不到文章');
select pg_temp.check_fails(format($$select public.guild_create_post(%L, 'x', '', null)$$, :'course_id'), '關閉交流後不能發文');
select pg_temp.check_fails(format($$select public.guild_create_reply(%L, 'x')$$, :'post_id'), '關閉交流後不能回覆');
select pg_temp.act_as(:A2, 'teacher2@school.edu');
update public.courses set guild_talk_enabled = true where id = :'course_id';

-- 移出的學生：不能讀寫，舊文章保留
select public.set_student_removed(:'course_id', :B1, true);
select pg_temp.check((select nickname = '小明' from public.guild_talk_posts(:'course_id', :'post_id')), '移出後舊文章保留');
select pg_temp.act_as(:B1, 'student1@gmail.com');
select pg_temp.check((select count(*) from public.guild_talk_posts(:'course_id', null, null, 50)) = 0, '移出後讀不到文章');
select pg_temp.check_fails(format($$select public.guild_create_reply(%L, 'x')$$, :'post_id'), '移出後不能回覆');
select pg_temp.act_as(:A2, 'teacher2@school.edu');
select public.set_student_removed(:'course_id', :B1, false);

-- 刪除
select pg_temp.act_as(:B1, 'student1@gmail.com');
select public.guild_delete_post(:'post_id');
select pg_temp.check((select deleted and title = '此文章已刪除' and body = '' and nickname is null and reply_count = 2 from public.guild_talk_posts(:'course_id', :'post_id')), '有回覆的文章刪除後只留下回覆');
select pg_temp.check_fails(format($$select public.guild_create_reply(%L, 'x')$$, :'post_id'), '已刪除的文章不能再回覆');
select public.guild_delete_reply((select id from public.guild_talk_replies(:'course_id', :'post_id') where is_mine));
select pg_temp.act_as(:B2, 'student2@gmail.com');
select public.guild_delete_reply(:'reply_id');
select pg_temp.as_service();
select pg_temp.check((select count(*) from public.guild_posts) = 0, '最後一則回覆刪除後，已刪除的文章一起移除');
select pg_temp.act_as(:B1, 'student1@gmail.com');
select public.guild_create_post(:'course_id', '沒人回', '', null) as post2 \gset
select public.guild_delete_post(:'post2');
select pg_temp.check((select count(*) from public.guild_talk_posts(:'course_id', null, null, 50)) = 0, '沒有回覆的文章直接刪除');
select pg_temp.as_service();

-- ---------- 未登入 ----------
grant execute on all functions in schema pg_temp to anon;
do $$ begin execute 'grant usage on schema ' || pg_my_temp_schema()::regnamespace || ' to anon'; end $$;
set role anon;
select pg_temp.check_fails($$select * from public.courses$$, '未登入者讀不到課程');
select pg_temp.check_fails($$select public.join_course('ZZZZZZ')$$, '未登入者不能呼叫函式');
select pg_temp.check_fails($$select * from public.platform_settings$$, '未登入者讀不到平台設定');
select pg_temp.check_fails($$select * from public.announcements$$, '未登入者讀不到公告');
select pg_temp.check_fails($$select public.mark_announcements_read(gen_random_uuid(), now())$$, '未登入者不能標記已讀');
select pg_temp.check_fails($$select * from public.guild_talk_posts(gen_random_uuid())$$, '未登入者讀不到交流文章');
select pg_temp.check_fails($$select public.assignment_rubric(gen_random_uuid())$$, '未登入者讀不到評分標準');
select pg_temp.check_fails($$select public.assignment_code_tests(gen_random_uuid())$$, '未登入者讀不到測試案例');
select pg_temp.check_fails($$select * from public.submission_test_results$$, '未登入者讀不到測試結果');
select pg_temp.check_fails($$select public.guild_create_post(gen_random_uuid(), 'x', '', null)$$, '未登入者不能發文');
reset role;

\echo 'ALL RLS TESTS PASSED'
