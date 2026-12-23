"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { isWorthCelebrating, type TrackedItem } from "@/lib/grading/tracker";
import { CrystalChart } from "./crystal-chart";
import { ConfettiRain } from "./confetti-rain";

/** 評分視窗：等待中、失敗，或任務結算（分數、XP、升級、能力值與新徽章）。關掉也不會中斷評分。 */
export function ResultDialog({
  item,
  onClose,
  onDetails,
  onRegrade,
}: {
  item: TrackedItem;
  onClose: () => void;
  onDetails: () => void;
  onRegrade: () => Promise<boolean>;
}) {
  const { row: sub, diff, settled: done } = item;
  const [regrading, setRegrading] = useState(false);
  const [regradeFailed, setRegradeFailed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // 離開頁面時 Next 只是把它藏起來，要自己關掉才不會擋住別頁
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
      aria-labelledby="grading-title"
    >
      {done && isWorthCelebrating(diff) && <ConfettiRain />}
      <div className="relative p-6 text-center">
        <p className="truncate text-sm text-ink-soft">{item.title}</p>
        {!done && (
          <>
            <div className="mx-auto grid size-20 animate-bounce place-items-center rounded-full bg-accent-soft text-4xl" aria-hidden>
              🧙
            </div>
            <h2 id="grading-title" className="heading mt-4 text-2xl">
              {sub?.status === "GRADING" ? "AI 導師正在評分…" : "已收到繳交，排隊等待評分…"}
            </h2>
            <p className="mt-2 text-sm text-ink-soft">通常需要幾十秒。你可以先關掉這個視窗，評分完成時會再通知你。</p>
          </>
        )}

        {done && sub?.status === "FAILED" && (
          <>
            <div className="text-5xl" aria-hidden>
              💥
            </div>
            <h2 id="grading-title" className="heading mt-2 text-2xl">
              評分失敗
            </h2>
            <p className="mt-2 text-sm text-ink-soft">{sub.error_message || "AI 評分時發生錯誤。"}</p>
            {regradeFailed && <p className="mt-2 text-sm text-bad">無法重新評分，請稍後再試。</p>}
            <button
              type="button"
              className="btn-primary mt-4"
              disabled={regrading}
              onClick={async () => {
                setRegrading(true);
                setRegradeFailed(!(await onRegrade()));
                setRegrading(false);
              }}
            >
              {regrading ? "送出中…" : "重新評分"}
            </button>
          </>
        )}

        {done && sub?.status === "GRADED" && (
          <>
            <p className="text-sm text-ink-soft">任務結算</p>
            <h2 id="grading-title" className="heading mt-1 text-5xl text-accent">
              {Number(sub.ai_score)} 分
            </h2>
            {diff && (
              <div className="mt-4 space-y-3">
                {diff.crystal && <CrystalChart crystal={diff.crystal} />}
                {diff.crystal?.countedScore != null && (
                  <p className="text-sm text-ink-soft">成績仍採計最高分 {diff.crystal.countedScore} 分，這次的結果不會讓成績下降。</p>
                )}
                <p className="heading text-xl">+{diff.xpDelta} XP</p>
                {diff.levelAfter > diff.levelBefore && (
                  <p className="rounded-xl bg-accent-soft p-3 text-lg">
                    🎉 升級！Lv.{diff.levelBefore} → <b>Lv.{diff.levelAfter}</b>　{diff.titleAfter}
                  </p>
                )}
                {diff.statDeltas.length > 0 && (
                  <ul className="flex flex-wrap justify-center gap-2 text-sm">
                    {diff.statDeltas.map((s) => (
                      <li key={s.name} title="角色能力值的變化" className={`chip ${s.delta > 0 ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`}>
                        能力值 {s.name} {s.delta > 0 ? "+" : ""}
                        {s.delta}
                      </li>
                    ))}
                  </ul>
                )}
                {diff.newBadges.length > 0 && (
                  <div>
                    <p className="text-sm text-ink-soft">獲得新徽章</p>
                    <ul className="mt-1 flex flex-wrap justify-center gap-2">
                      {diff.newBadges.map((b) => (
                        <li key={b.id} className="chip bg-accent-soft py-1 text-base">
                          {b.icon} {b.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {sub.mentor_comment && (
              <blockquote className="mt-4 rounded-xl bg-surface-2 p-3 text-left text-sm leading-relaxed">🧙 {sub.mentor_comment}</blockquote>
            )}
          </>
        )}

        <div className="mt-6 flex gap-2">
          <button type="button" className="btn-ghost flex-1" onClick={onClose}>
            {done ? "關閉" : "先關掉，稍後再看"}
          </button>
          {done && (
            <button type="button" className="btn-primary flex-1" onClick={onDetails}>
              查看完整回饋
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
