"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { regenerateJoinCode, setArchived, setJoinEnabled, updateCourseSettings } from "@/app/actions/courses";
import { ActionButton } from "@/components/action-button";

export function JoinCodePanel({ courseId, code, enabled, archived }: { courseId: string; code: string; enabled: boolean; archived: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="card p-5">
      <h2 className="heading text-lg">🔑 課程代碼</h2>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className={`rounded-xl bg-surface-2 px-4 py-2 font-mono text-3xl tracking-[0.3em] ${enabled && !archived ? "" : "line-through opacity-50"}`}>
          {code}
        </span>
        <button
          type="button"
          className="btn-ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "已複製" : "複製"}
        </button>
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        {archived ? "課程已封存，代碼無法使用。" : enabled ? "學生登入後輸入這組代碼就能加入。" : "目前已停用：新學生無法加入，已加入的學生不受影響。"}
      </p>
      {!archived && (
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton action={() => setJoinEnabled(courseId, !enabled)}>{enabled ? "停用代碼" : "重新開放"}</ActionButton>
          <ActionButton confirm="產生新代碼後，舊代碼會立即失效（已加入的學生不受影響）。確定嗎？" action={() => regenerateJoinCode(courseId)}>
            重新產生代碼
          </ActionButton>
        </div>
      )}
    </section>
  );
}

export function SettingsForm({
  courseId,
  initial,
}: {
  courseId: string;
  initial: { name: string; term: string; mentorPersona: string; leaderboardEnabled: boolean; guildTalkEnabled: boolean };
}) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card space-y-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateCourseSettings(courseId, v);
          setMsg(r.ok ? { ok: true, text: "已儲存" } : { ok: false, text: r.error });
        });
      }}
    >
      <h2 className="heading text-lg">⚙️ 課程與遊戲設定</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <div>
          <label className="label" htmlFor="cname">課程名稱</label>
          <input id="cname" className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={100} required />
        </div>
        <div>
          <label className="label" htmlFor="cterm">學期</label>
          <input id="cterm" className="input" value={v.term} onChange={(e) => setV({ ...v, term: e.target.value })} maxLength={50} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="persona">導師人設（AI 用這個角色口吻寫導師評語）</label>
        <textarea id="persona" className="input min-h-20" value={v.mentorPersona} onChange={(e) => setV({ ...v, mentorPersona: e.target.value })} maxLength={300} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-[var(--accent)]"
          checked={v.leaderboardEnabled}
          onChange={(e) => setV({ ...v, leaderboardEnabled: e.target.checked })}
        />
        顯示排行榜
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-[var(--accent)]"
          checked={v.guildTalkEnabled}
          onChange={(e) => setV({ ...v, guildTalkEnabled: e.target.checked })}
        />
        <span>
          開放公會交流
          <span className="block text-xs text-ink-soft">關閉後學生看不到也不能發表文章，既有文章會保留。</span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "儲存中…" : "儲存設定"}</button>
        {msg && <span className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export function ArchivePanel({ courseId, archived, filesDeleted }: { courseId: string; archived: boolean; filesDeleted: boolean }) {
  const router = useRouter();
  const [deleteFiles, setDeleteFiles] = useState(false);
  return (
    <section className="card p-5">
      <h2 className="heading text-lg">📦 封存課程</h2>
      {archived ? (
        <>
          <p className="mt-2 text-sm text-ink-soft">
            課程已封存，學生看不到這門課。{filesDeleted && "繳交檔案已刪除。"}
          </p>
          <div className="mt-3">
            <ActionButton action={() => setArchived(courseId, false)} onDone={() => router.refresh()}>
              解除封存
            </ActionButton>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink-soft">
            封存後學生看不到這門課（課程列表、成績、回饋、徽章都不顯示，也不能繳交或用代碼加入），只有教師看得到。之後可以解除封存。
          </p>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--bad)]" checked={deleteFiles} onChange={(e) => setDeleteFiles(e.target.checked)} />
            <span>
              同時<b>刪除還留著的繳交檔案</b>（等待評分的，以及舊的繳交；其他檔案評分後就已刪除）。分數與 AI 回饋等文字紀錄會保留。<b>檔案刪除後無法復原</b>，等待評分的繳交會評分失敗。
            </span>
          </label>
          <div className="mt-3">
            <ActionButton
              className={deleteFiles ? "btn-danger" : "btn-ghost"}
              confirm={deleteFiles ? "封存並永久刪除這門課所有繳交檔案？刪除後無法復原。" : "確定封存這門課？"}
              action={() => setArchived(courseId, true, deleteFiles)}
              onDone={() => router.refresh()}
            >
              {deleteFiles ? "封存並刪除檔案" : "封存課程"}
            </ActionButton>
          </div>
        </>
      )}
    </section>
  );
}
