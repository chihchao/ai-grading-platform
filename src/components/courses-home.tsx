"use client";

import { useCallback, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ArchipelagoCourse } from "@/components/island/archipelago-scene";
import { HeroAchievements, HeroStatus, type Hero } from "@/components/hero-card";
import { SceneBoundary, useNight, useSceneKey, useStill, useSupports3d } from "@/components/island/scene-host";

const ArchipelagoScene = dynamic(() => import("@/components/island/archipelago-scene"), {
  ssr: false,
  loading: () => <p className="absolute inset-0 grid place-items-center text-ink-soft">正在前往課程群島…</p>,
});

export type HomeMenu = { id: string; icon: string; label: string; content: ReactNode };

/** 登入後的首頁：全螢幕 3D 群島，每門課一座島。裝置無法顯示 3D 時才改用列表 */
export function CoursesHome({ courses, hero, menus }: { courses: ArchipelagoCourse[]; hero: Hero; menus: HomeMenu[] }) {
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
        <section aria-label="我的角色" className="card p-5">
          <HeroStatus hero={hero} show3d={false} />
          <HeroAchievements overview={hero.overview} />
        </section>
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

  // 寬螢幕的資訊卡直接列出能力與徽章，其他尺寸收進選單
  const items: (HomeMenu & { compact?: boolean })[] = [
    {
      id: "profile",
      icon: "🏅",
      label: "能力與徽章",
      compact: true,
      content: (
        <div className="card px-5 pb-5 pt-1">
          <HeroAchievements overview={hero.overview} />
        </div>
      ),
    },
    ...menus,
  ];
  const menu = items.find((m) => m.id === menuId);
  return (
    <div className="fixed inset-0 overflow-hidden">
      <SceneBoundary onFail={() => setFailed(true)}>
        <ArchipelagoScene key={sceneKey} courses={courses} time={night ? "night" : "day"} still={still} onSelect={enter} />
      </SceneBoundary>
      {/* 資訊卡的寬高要和 archipelago-scene.tsx 的 covered() 一致，群島才不會被擋住 */}
      <div className="pointer-events-none absolute inset-3 top-18 z-20 flex flex-col items-start gap-3 lg:flex-row">
        <h1 className="sr-only">我的課程</h1>
        <section aria-label="我的角色" className="card pointer-events-auto w-full max-w-80 shrink-0 p-3 lg:max-h-full lg:w-75 lg:overflow-y-auto lg:overscroll-contain lg:p-4">
          <HeroStatus hero={hero} show3d />
          <div className="hidden lg:block">
            <HeroAchievements overview={hero.overview} />
          </div>
        </section>
        <div className="flex min-h-0 w-full flex-1 flex-col items-start gap-3 lg:h-full">
        <nav aria-label="課程選單" className="pointer-events-auto flex flex-wrap gap-2">
          {items.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-expanded={menuId === m.id}
              className={`btn-ghost px-3 py-1.5 max-sm:px-2 max-sm:py-1 max-sm:text-xs ${m.compact ? "lg:hidden" : ""} ${menuId === m.id ? "border-accent" : ""}`}
              onClick={() => setMenuId(menuId === m.id ? null : m.id)}
            >
              <span aria-hidden>{m.icon}</span>
              {m.label}
            </button>
          ))}
        </nav>
        {menu && (
          <section aria-label={menu.label} className={`${menu.compact ? "lg:hidden" : ""} board pointer-events-auto mb-3 min-h-0 w-full max-w-md overflow-y-auto overscroll-contain p-3 pb-5`}>
            {menu.content}
          </section>
        )}
        {courses.length === 0 && <p className="card pointer-events-auto max-w-md p-3 text-sm text-ink-soft">{empty}</p>}
        </div>
      </div>
    </div>
  );
}
