import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findRisks } from "./migration-risks.mjs";

describe("會刪除資料的 migration", () => {
  it.each([
    "drop table public.courses;",
    "DROP TABLE IF EXISTS courses CASCADE;",
    "alter table public.courses drop column term;",
    "alter table courses add column a int, drop term;",
    "alter table courses drop constraint c, drop column term;",
    "alter table courses alter column term type int using term::int;",
    "alter table courses alter term set data type int;",
    "truncate public.courses;",
    "delete from public.courses where true;",
    "with old as (select 1) delete from courses;",
    "drop function f() cascade;",
    "do $$ begin delete from public.courses; end $$;",
    "do language plpgsql $x$ begin if true then drop table courses; end if; end $x$;",
    "create table a (id int); -- 說明\ndrop table b;",
  ])("標出：%s", (sql) => expect(findRisks(sql)).toHaveLength(1));

  it.each([
    "alter table courses add column note text not null default 'drop table x; delete from y';",
    "alter table courses alter column note drop not null;",
    "alter table courses alter column note drop default;",
    "alter table courses drop constraint courses_check;",
    "drop policy p on courses; drop function f(); drop trigger t on courses; drop index i;",
    "-- drop table courses;\n/* truncate courses; */ select 1;",
    "create function f() returns void language sql as $$ delete from public.courses; $$;",
    "create table a (id int references b (id) on delete cascade);",
    "revoke delete on courses from anon;",
  ])("不標：%s", (sql) => expect(findRisks(sql)).toEqual([]));

  // 經確認要刪除資料的 migration：檔名與會被標出的敘述數
  const approved: Record<string, number> = { "20270102043716_drop_code_tests.sql": 3 };

  it("現有的 migration 除了已確認的，都沒有會刪除資料的敘述", () => {
    const dir = join(import.meta.dirname, "../supabase/migrations");
    for (const f of readdirSync(dir)) expect(findRisks(readFileSync(join(dir, f), "utf8")), f).toHaveLength(approved[f] ?? 0);
  });
});
