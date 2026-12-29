"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { GUILD, type IslandQuest } from "@/lib/island/layout";
import { useGrading } from "@/components/grading-provider";
import { SceneBoundary, useNight, useSceneKey, useSupports3d } from "@/components/island/scene-host";
import { usePanelWide } from "@/lib/island/panel";
import { rememberView, type CourseViewMode } from "@/lib/island/view";

const IslandScene = dynamic(() => import("@/components/island/island-scene"), {
  ssr: false,
  loading: () => <p className="absolute inset-0 grid place-items-center text-ink-soft">正在前往課程島嶼…</p>,
});

export type IslandMenu = { id: string; icon: string; label: string; content: ReactNode };

export function CourseView({
  courseId,
  initialView,
  quests,
  email,
  level,
  status,
  menus,
  unread,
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
  /** 未讀公告的數量 */
  unread: number;
  manageLink: ReactNode;
  /** 2D 課程頁的標題與內容 */
  header: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { celebration, infusion, registerStage } = useGrading();
  const [view, setView] = useState(initialView);
  const [failed, setFailed] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const available = useSupports3d() && !failed;
  const night = useNight();

  const sceneKey = useSceneKey();

  const base = `/courses/${courseId}`;
  const guildOpen = pathname === `${base}/guild` || pathname.startsWith(`${base}/guild/`);
  const panelOpen = guildOpen || pathname.startsWith(`${base}/quests/`);
  // 面板放大時島嶼被完全蓋住，不該再點到或走動
  const covered = usePanelWide() && panelOpen && !infusion;
  const inPanel = useRef(false);
  useEffect(() => {
    inPanel.current = panelOpen;
  }, [panelOpen]);

  const openPlace = useCallback(
    (id: string) => {
      setMenuId(null);
      const href = id === GUILD.id ? `${base}/guild` : `${base}/quests/${id}`;
      // 已有面板開著就直接換掉，按一次上一頁就回到島上
      if (inPanel.current) router.replace(href, { scroll: false });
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
    <div className="fixed inset-0 overflow-hidden" inert={covered}>
      <SceneBoundary onFail={() => setFailed(true)}>
        <IslandScene
          key={sceneKey}
          courseId={courseId}
          quests={quests}
          email={email}
          level={level}
          time={night ? "night" : "day"}
          panelOpen={panelOpen}
          celebration={celebration}
          infusion={infusion}
          onStage={registerStage}
          guild={{ unread }}
          onQuestEnter={openPlace}
          onQuestLeave={noop}
        />
      </SceneBoundary>

      <div className="pointer-events-none absolute inset-3 top-18 z-20 flex flex-col items-start gap-3">
        {/* 選單排在資訊卡右側；面板打開時讓出右邊的位置，放不下就先收起 */}
        <div className={`flex w-full items-start gap-2 sm:gap-3 ${panelOpen ? "lg:pr-[calc(var(--panel-width)+1rem)]" : ""}`}>
          <div className="card pointer-events-auto w-52 shrink-0 px-4 py-2.5 sm:w-64">{status}</div>
          <nav aria-label="島嶼選單" className={`flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-2.5 *:pointer-events-auto sm:gap-x-2 ${panelOpen ? "max-lg:hidden" : ""}`}>
            <button type="button" aria-expanded={guildOpen} className={`btn-ghost px-3 py-1.5 max-sm:px-2 max-sm:py-1 max-sm:text-xs ${guildOpen ? "border-accent" : ""}`} onClick={() => openPlace(GUILD.id)}>
              <span aria-hidden>🏰</span>
              公會
              {unread > 0 && (
                <span className="chip bg-bad px-1.5 text-white" aria-label={`${unread} 則新公告`}>
                  {unread}
                </span>
              )}
            </button>
            {menus.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-expanded={menuId === m.id}
                className={`btn-ghost px-3 py-1.5 max-sm:px-2 max-sm:py-1 max-sm:text-xs ${menuId === m.id ? "border-accent" : ""}`}
                onClick={() => setMenuId(menuId === m.id ? null : m.id)}
              >
                <span aria-hidden>{m.icon}</span>
                {m.label}
              </button>
            ))}
            <button type="button" className="btn-ghost px-3 py-1.5 max-sm:px-2 max-sm:py-1 max-sm:text-xs" onClick={() => switchView("2d")}>
              2D 畫面
            </button>
            {manageLink}
          </nav>
        </div>
        {menu && (
          <section
            aria-label={menu.label}
            data-panel
            className="board pointer-events-auto mb-3 min-h-0 w-full max-w-[30rem] overflow-y-auto overscroll-contain p-3 pb-5"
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
