"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useGrading } from "@/components/grading-provider";
import { setPanelWide, usePanelWide } from "@/lib/island/panel";
import { InPanel } from "./panel-link";

/** 側邊面板（手機從底部滑出）。不擋住後面的島嶼，走路時可以繼續看內容；「放大閱讀」時才蓋滿畫面 */
export function SidePanel({
  label,
  onClose,
  children,
}: {
  label: string;
  /** 預設回到課程頁；原型頁沒有網址可回才需要給 */
  onClose?: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const { infusion } = useGrading();
  const wide = usePanelWide();
  // 按下時才讀網址，面板外框就能預先產生、一點就出現
  const close = useCallback(() => {
    if (onClose) onClose();
    else router.replace(location.pathname.split("/").slice(0, 3).join("/"), { scroll: false });
  }, [router, onClose]);

  useEffect(() => ref.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // 打字時的 Esc 可能是取消輸入法選字；評分視窗也有自己的 Esc
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, dialog")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      data-panel
      className={`slide-panel board fixed inset-x-0 bottom-0 z-30 flex flex-col transition-transform duration-300 outline-none max-sm:rounded-b-none max-sm:border-b-0 sm:top-18 sm:right-3 sm:bottom-5 ${wide ? "max-sm:h-[calc(100dvh-4.5rem)]" : "max-sm:h-[72dvh]"} ${
        wide && !infusion ? "sm:left-3" : "sm:left-auto sm:w-(--panel-width)" // 注入動畫時先縮回，才看得到島嶼
      } ${
        infusion ? "max-sm:translate-y-full" : "" // 手機上先讓開，才看得到注入動畫
      }`}
    >
      <div className="flex justify-end gap-2 px-4 pt-3">
        <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setPanelWide(!wide)}>
          <span aria-hidden>{wide ? "⤡" : "⤢"}</span>
          {wide ? "縮小面板" : "放大閱讀"}
        </button>
        <button type="button" className="btn-ghost px-3 py-1.5" onClick={close}>
          ✕ 關閉
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-8">
        <div className="mx-auto max-w-[46rem]">
          <InPanel value>{children}</InPanel>
        </div>
      </div>
    </aside>
  );
}
