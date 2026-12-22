"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getResultDiff, getSubmission, regradeSubmission } from "@/app/actions/submissions";
import type { SubmissionRow } from "@/lib/data";
import type { ProfileDiff } from "@/lib/rpg";

/**
 * 繳交後的評分畫面：以 Supabase Realtime 訂閱這筆繳交的狀態，並每 5 秒查一次作為備援。
 * 評分完成時顯示結算（分數、XP、升級、能力值與新徽章）。關掉頁面也不會中斷評分。
 */
export function GradingWatcher({ submissionId, onClose }: { submissionId: string; onClose: () => void }) {
  const router = useRouter();
  const [sub, setSub] = useState<Pick<SubmissionRow, "status" | "ai_score" | "ai_feedback" | "mentor_comment" | "error_message"> | null>(null);
  const [diff, setDiff] = useState<ProfileDiff | null>(null);
  const [regrading, setRegrading] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const done = sub?.status === "GRADED" || sub?.status === "FAILED";

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (done) return;
    let cancelled = false;
    const refreshRow = async () => {
      const row = await getSubmission(submissionId);
      if (!cancelled && row) setSub(row);
    };
    void refreshRow();

    const supabase = createClient();
    // 名稱每次都要不同：同名頻道還在關閉時重新訂閱，套件會交回舊頻道，之後收不到任何推播
    const channel = supabase
      .channel(`submission-${submissionId}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "submissions", filter: `id=eq.${submissionId}` },
        () => void refreshRow(),
      );
    // 要先帶上登入身分再訂閱，否則會被當成未登入者而遭拒絕
    void supabase.realtime.setAuth().then(() => {
      if (!cancelled) channel.subscribe();
    });
    const timer = setInterval(refreshRow, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [submissionId, done]);

  // AI 忙碌時繳交會放回佇列，要有人載入頁面才會繼續評分；停在這個畫面等待時就由這裡觸發
  const queued = sub?.status === "PENDING";
  useEffect(() => {
    if (!queued) return;
    const timer = setInterval(() => router.refresh(), 30_000);
    return () => clearInterval(timer);
  }, [queued, router]);

  useEffect(() => {
    if (sub?.status !== "GRADED") return;
    void getResultDiff(submissionId).then((r) => r.ok && setDiff(r.data));
  }, [sub?.status, submissionId]);

  function close() {
    dialogRef.current?.close();
    router.refresh();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
      aria-labelledby="grading-title"
    >
      <div className="p-6 text-center">
        {!done && (
          <>
            <div className="mx-auto grid size-20 animate-bounce place-items-center rounded-full bg-accent-soft text-4xl" aria-hidden>
              🧙
            </div>
            <h2 id="grading-title" className="heading mt-4 text-2xl">
              {sub?.status === "GRADING" ? "AI 導師正在評分…" : "已收到繳交，排隊等待評分…"}
            </h2>
            <p className="mt-2 text-sm text-ink-soft">通常需要幾十秒。你可以先關掉這個視窗，評分完成後回到任務頁就看得到結果。</p>
          </>
        )}

        {sub?.status === "FAILED" && (
          <>
            <div className="text-5xl" aria-hidden>
              💥
            </div>
            <h2 id="grading-title" className="heading mt-2 text-2xl">
              評分失敗
            </h2>
            <p className="mt-2 text-sm text-ink-soft">{sub.error_message || "AI 評分時發生錯誤。"}</p>
            <button
              className="btn-primary mt-4"
              disabled={regrading}
              onClick={async () => {
                setRegrading(true);
                const r = await regradeSubmission(submissionId);
                setRegrading(false);
                if (r.ok) setSub({ ...sub, status: "PENDING" });
              }}
            >
              {regrading ? "送出中…" : "重新評分"}
            </button>
          </>
        )}

        {sub?.status === "GRADED" && (
          <>
            <p className="text-sm text-ink-soft">任務結算</p>
            <h2 id="grading-title" className="heading mt-1 text-5xl text-accent">
              {Number(sub.ai_score)} 分
            </h2>
            {diff && (
              <div className="mt-4 space-y-3">
                <p className="heading text-xl">+{diff.xpDelta} XP</p>
                {diff.levelAfter > diff.levelBefore && (
                  <p className="rounded-xl bg-accent-soft p-3 text-lg">
                    🎉 升級！Lv.{diff.levelBefore} → <b>Lv.{diff.levelAfter}</b>　{diff.titleAfter}
                  </p>
                )}
                {diff.statDeltas.length > 0 && (
                  <ul className="flex flex-wrap justify-center gap-2 text-sm">
                    {diff.statDeltas.map((s) => (
                      <li key={s.name} className={`chip ${s.delta > 0 ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`}>
                        {s.name} {s.delta > 0 ? "+" : ""}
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

        <button className="btn-ghost mt-6 w-full" onClick={close}>
          {done ? "查看完整回饋" : "先關掉，稍後再看"}
        </button>
      </div>
    </dialog>
  );
}
