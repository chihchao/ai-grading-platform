import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoursesHome } from "@/components/courses-home";
import type { IslandQuest, QuestStatus } from "@/lib/island/layout";
import { levelInfo, xpForLevel, type PlayerOverview } from "@/lib/rpg";
import { TopBarShell } from "@/components/top-bar";

export const metadata: Metadata = { title: "課程群島原型" };

const NAMES = ["程式設計入門", "資料科學導論", "教育心理學", "網頁設計與使用者體驗研究專題", "統計學", "演算法", "科學閱讀", "專題討論"];

const STATUSES: QuestStatus[] = ["perfect", "completed", "todo", "grading", "completed", "closed"];
const fakeQuests = (count: number): IslandQuest[] =>
  Array.from({ length: count }, (_, i) => {
    const status = STATUSES[(i + count) % STATUSES.length];
    return {
      id: `quest-${i}`, title: `任務 ${i + 1}`, kind: i % 3 === 1 ? "quiz" : "upload", line: i % 4 < 2 ? "main" : "side", difficulty: (i % 5) + 1, status,
      mastery: status === "completed" ? 0.8 : status === "perfect" ? 1 : 0,
    };
  });

function fakeOverview(level: number): PlayerOverview {
  const xp = xpForLevel(level);
  return level === 1
    ? { ...levelInfo(0), completed: 0, topIndex: 0, stats: {}, badges: {} }
    : { ...levelInfo(xp), totalXp: xp * 2, completed: 18, topIndex: 0, stats: { 邏輯思考: 86.5, 創意表達: 52, 資料判讀: 47.5, 溝通協作: 30, 問題解決: 21.5 }, badges: { first_quest: 4, perfect: 2, comeback: 1, specialist: 1 } };
}

async function Prototype({ searchParams }: { searchParams: Promise<{ n?: string; level?: string }> }) {
  const params = await searchParams;
  const n = Math.min(24, Math.max(0, Number(params.n ?? 5) || 0));
  const level = Math.min(20, Math.max(1, Number(params.level ?? 5) || 1));
  const courses = Array.from({ length: n }, (_, i) => ({ id: `course-${i}`, name: NAMES[i % NAMES.length], note: "115-1 · 學生", quests: fakeQuests(3 + ((i * 5) % 14)) }));
  return <CoursesHome key={n} courses={courses} hero={{ name: "王小明", email: "student1@example.com", courseCount: n, topCourse: courses[0]?.name ?? null, overview: fakeOverview(n ? level : 1) }} menus={[{ id: "join", icon: "🔑", label: "加入課程", content: <p className="card p-4">表單位置</p> }]} />;
}

/** 外觀原型：只用假資料，只在開發環境開放；用 ?n= 指定課程數量、?level= 指定最高等級 */
export default function Page({ searchParams }: PageProps<"/prototype/courses">) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <>
      <TopBarShell>
        <button className="btn-ghost px-3 py-1.5">登出</button>
      </TopBarShell>
      <Suspense>
        <Prototype searchParams={searchParams as Promise<{ n?: string; level?: string }>} />
      </Suspense>
    </>
  );
}
