"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useGrading } from "@/components/grading-provider";
import { InPanel } from "./panel-link";

/** 側邊面板（手機從底部滑出）。不擋住後面的島嶼，走路時可以繼續看內容 */
export function SidePanel({ label, children }: { label: string; children: React.ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const { infusion } = useGrading();
  // 按下時才讀網址，面板外框就能預先產生、一點就出現
  const close = useCallback(() => router.replace(location.pathname.split("/").slice(0, 3).join("/"), { scroll: false }), [router]);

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
      className={`slide-panel fixed inset-x-0 bottom-0 z-30 flex h-[72dvh] flex-col rounded-t-3xl border border-line bg-bg shadow-2xl transition-transform duration-300 outline-none sm:top-14 sm:left-auto sm:h-auto sm:w-[30rem] sm:rounded-none sm:rounded-l-3xl ${
        infusion ? "max-sm:translate-y-full" : "" // 手機上先讓開，才看得到注入動畫
      }`}
    >
      <div className="flex justify-end px-4 pt-3">
        <button type="button" className="btn-ghost px-3 py-1.5" onClick={close}>
          ✕ 關閉
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-8">
        <InPanel value>{children}</InPanel>
      </div>
    </aside>
  );
}
