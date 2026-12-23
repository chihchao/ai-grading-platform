import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoursesHome } from "@/components/courses-home";
import { TopBarShell } from "@/components/top-bar";

export const metadata: Metadata = { title: "課程群島原型" };

const NAMES = ["程式設計入門", "資料科學導論", "教育心理學", "網頁設計與使用者體驗研究專題", "統計學", "演算法", "科學閱讀", "專題討論"];

async function Prototype({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const n = Math.min(24, Math.max(0, Number((await searchParams).n ?? 5) || 0));
  const courses = Array.from({ length: n }, (_, i) => ({ id: `course-${i}`, name: NAMES[i % NAMES.length], note: "115-1 · 學生" }));
  return <CoursesHome key={n} courses={courses} menus={[{ id: "join", icon: "🔑", label: "加入課程", content: <p className="card p-4">表單位置</p> }]} />;
}

/** 外觀原型：只用假資料，只在開發環境開放；用 ?n= 指定課程數量 */
export default function Page({ searchParams }: PageProps<"/prototype/courses">) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <>
      <TopBarShell>
        <button className="btn-ghost px-3 py-1.5">登出</button>
      </TopBarShell>
      <Suspense>
        <Prototype searchParams={searchParams as Promise<{ n?: string }>} />
      </Suspense>
    </>
  );
}
