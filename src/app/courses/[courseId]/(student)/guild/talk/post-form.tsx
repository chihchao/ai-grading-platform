"use client";

import { useId, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions/result";
import { createTalkPost, type TalkPostInput } from "@/app/actions/guild-talk";
import { usePanelReplace } from "../../panel-link";

export type QuestOption = { id: string; title: string };

/** 發文與編輯共用的欄位 */
export function PostFields({
  quests,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  quests: QuestOption[];
  initial: TalkPostInput;
  submitLabel: string;
  /** 成功後要做的事由呼叫的一方處理 */
  onSubmit: (v: TalkPostInput) => Promise<ActionResult<unknown>>;
  onCancel?: () => void;
}) {
  const uid = useId();
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await onSubmit(v);
          if (!r.ok) setError(r.error);
          else setV(initial); // Next.js 會保留離開頁面的狀態，不清空的話下次發文會看到上一篇
        });
      }}
    >
      <p className="rounded-xl bg-accent-soft p-3 text-sm">可以討論想法，請勿貼答案。同學只會看到你的暱稱，老師看得到你的真實身分。</p>
      <div>
        <label className="label" htmlFor={`${uid}-title`}>標題</label>
        <input id={`${uid}-title`} className="input" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={200} required />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-body`}>內容（可留空；網址會自動變成連結）</label>
        <textarea id={`${uid}-body`} className="input min-h-36" value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} maxLength={20000} />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-quest`}>相關任務</label>
        <select id={`${uid}-quest`} className="input" value={v.assignmentId} onChange={(e) => setV({ ...v, assignmentId: e.target.value })}>
          <option value="">不連到任務</option>
          {quests.map((q) => (
            <option key={q.id} value={q.id}>{q.title}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{error}</p>}
      <div className="flex gap-3">
        <button className="btn-primary px-6" disabled={pending}>{pending ? "處理中…" : submitLabel}</button>
        {onCancel && (
          <button type="button" className="btn-ghost" disabled={pending} onClick={onCancel}>
            取消
          </button>
        )}
      </div>
    </form>
  );
}

export function NewPostForm({ courseId, quests, questId }: { courseId: string; quests: QuestOption[]; questId: string }) {
  const replace = usePanelReplace();
  return (
    <PostFields
      quests={quests}
      initial={{ title: "", body: "", assignmentId: questId }}
      submitLabel="發表文章"
      onSubmit={async (v) => {
        const r = await createTalkPost(courseId, v);
        if (r.ok) replace(`/courses/${courseId}/guild/talk/${r.data.id}`);
        return r;
      }}
    />
  );
}
