"use client";

import { useCallback, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ArchipelagoCourse } from "@/components/island/archipelago-scene";
import { SceneBoundary, useNight, useSceneKey, useStill, useSupports3d } from "@/components/island/scene-host";

const ArchipelagoScene = dynamic(() => import("@/components/island/archipelago-scene"), {
  ssr: false,
  loading: () => <p className="absolute inset-0 grid place-items-center text-ink-soft">正在前往課程群島…</p>,
});

export type HomeMenu = { id: string; icon: string; label: string; content: ReactNode };

/** 登入後的首頁：全螢幕 3D 群島，每門課一座島。裝置無法顯示 3D 時才改用列表 */
export function CoursesHome({ courses, menus }: { courses: ArchipelagoCourse[]; menus: HomeMenu[] }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(courses.length ? null : (menus[0]?.id ?? null));
  const available = useSupports3d() && !failed;
  const night = useNight();
  const still = useStill();
  const sceneKey = useSceneKey();
  const enter = useCallback((id: string) => router.push(`/courses/${id}`), [router]);
  const empty = "還沒有加入任何課程。請向老師索取課程代碼，輸入後就會出現課程島嶼。";

  if (!available) {
    return (
      <div className="space-y-6">
        <p role="status" className="card p-3 text-sm text-ink-soft">
          這個裝置或瀏覽器無法顯示 3D 群島，已改用列表。
        </p>
        <h1 className="heading text-2xl">我的課程</h1>
        {courses.length === 0 && <p className="card p-4 text-ink-soft">{empty}</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <li key={c.id}>
              <Link href={`/courses/${c.id}`} className="card block p-4 hover:border-accent">
                <p className="heading truncate text-lg">🏝️ {c.name}</p>
                <p className="text-sm text-ink-soft">{c.note}</p>
              </Link>
            </li>
          ))}
        </ul>
        {menus.map((m) => (
          <section key={m.id} aria-label={m.label}>
            {m.content}
          </section>
        ))}
      </div>
    );
  }

  const menu = menus.find((m) => m.id === menuId);
  return (
    <div className="fixed inset-0 overflow-hidden">
      <SceneBoundary onFail={() => setFailed(true)}>
        <ArchipelagoScene key={sceneKey} courses={courses} time={night ? "night" : "day"} still={still} onSelect={enter} />
      </SceneBoundary>
      <div className="pointer-events-none absolute inset-3 top-18 z-20 flex flex-col items-start gap-3">
        <h1 className="sr-only">我的課程</h1>
        <nav aria-label="課程選單" className="pointer-events-auto flex flex-wrap gap-2">
          {menus.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-expanded={menuId === m.id}
              className={`btn-ghost px-3 py-1.5 ${menuId === m.id ? "border-accent" : ""}`}
              onClick={() => setMenuId(menuId === m.id ? null : m.id)}
            >
              <span aria-hidden>{m.icon}</span>
              {m.label}
            </button>
          ))}
        </nav>
        {menu && (
          <section aria-label={menu.label} className="board pointer-events-auto mb-3 min-h-0 w-full max-w-md overflow-y-auto overscroll-contain p-3 pb-5">
            {menu.content}
          </section>
        )}
        {courses.length === 0 && <p className="card pointer-events-auto max-w-md p-3 text-sm text-ink-soft">{empty}</p>}
      </div>
    </div>
  );
}
