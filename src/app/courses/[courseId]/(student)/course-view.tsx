"use client";

import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import type { IslandQuest } from "@/lib/island/layout";
import { useGrading } from "@/components/grading-provider";
import { rememberView, supports3d, type CourseViewMode } from "@/lib/island/view";

const IslandScene = dynamic(() => import("@/components/island/island-scene"), {
  ssr: false,
  loading: () => <p className="absolute inset-0 grid place-items-center text-ink-soft">正在前往課程島嶼…</p>,
});

const DARK = "(prefers-color-scheme: dark)";
const subscribeDark = (cb: () => void) => {
  const q = matchMedia(DARK);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};
const never = () => () => {};

/** 3D 畫面載入或執行失敗時改用 2D */
class SceneBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export type IslandMenu = { id: string; icon: string; label: string; content: ReactNode };

export function CourseView({
  courseId,
  initialView,
  quests,
  email,
  level,
  status,
  menus,
  manageLink,
  header,
  children,
}: {
  courseId: string;
  initialView: CourseViewMode;
  quests: IslandQuest[];
  email: string;
  level: number;
  /** 島嶼左上角的角色狀態 */
  status: ReactNode;
  menus: IslandMenu[];
  manageLink: ReactNode;
  /** 2D 課程頁的標題與內容 */
  header: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { celebration } = useGrading();
  const [view, setView] = useState(initialView);
  const [failed, setFailed] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const available = useSyncExternalStore(never, supports3d, () => true) && !failed;
  const night = useSyncExternalStore(subscribeDark, () => matchMedia(DARK).matches, () => false);

  // 離開頁面時 Next 只是把它藏起來，但 3D 畫布已被釋放，回來要用全新的一份
  const [sceneKey, setSceneKey] = useState(0);
  useLayoutEffect(() => () => setSceneKey((n) => n + 1), []);

  const base = `/courses/${courseId}`;
  const panelOpen = pathname.startsWith(`${base}/quests/`);
  const inQuest = useRef(false);
  useEffect(() => {
    inQuest.current = panelOpen;
  }, [panelOpen]);

  const openQuest = useCallback(
    (id: string) => {
      setMenuId(null);
      const href = `${base}/quests/${id}`;
      // 已有任務開著就直接換掉，按一次上一頁就回到島上
      if (inQuest.current) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    },
    [router, base],
  );

  const switchView = (next: CourseViewMode) => {
    rememberView(next);
    setMenuId(null);
    setView(next);
  };

  if (view === "2d" || !available) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end gap-3">
          {header}
          {available && (
            <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => switchView("3d")}>
              🏝️ 前往 3D 島嶼
            </button>
          )}
          {manageLink}
        </div>
        {!available && view === "3d" && (
          <p role="status" className="card p-3 text-sm text-ink-soft">
            這個裝置或瀏覽器無法顯示 3D 島嶼，已改用 2D 畫面，功能完全相同。
          </p>
        )}
        {children}
      </div>
    );
  }

  const menu = menus.find((m) => m.id === menuId);
  return (
    <div className="fixed inset-x-0 top-14 bottom-0 overflow-hidden">
      <SceneBoundary onFail={() => setFailed(true)}>
        <IslandScene
          key={sceneKey}
          quests={quests}
          email={email}
          level={level}
          time={night ? "night" : "day"}
          panelOpen={panelOpen}
          celebration={celebration}
          onQuestEnter={openQuest}
          onQuestLeave={noop}
        />
      </SceneBoundary>

      <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-start gap-2">
        <div className="card pointer-events-auto w-52 px-4 py-2.5 sm:w-64">{status}</div>
        <nav aria-label="島嶼選單" className={`pointer-events-auto flex flex-wrap gap-2 ${panelOpen ? "max-sm:hidden" : ""}`}>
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
          <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => switchView("2d")}>
            2D 畫面
          </button>
          {manageLink}
        </nav>
        {menu && (
          <section
            aria-label={menu.label}
            data-panel
            className="pointer-events-auto min-h-0 w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl border border-line bg-bg p-4 shadow-2xl"
            onClick={(e) => {
              if (e.target instanceof HTMLElement && e.target.closest("a")) setMenuId(null);
            }}
          >
            {menu.content}
          </section>
        )}
        {quests.length === 0 && !menu && (
          <p className="card pointer-events-auto max-w-xs p-3 text-sm text-ink-soft">島上還沒有任務，老師建立後就會出現建築。</p>
        )}
      </div>
    </div>
  );
}

const noop = () => {};
