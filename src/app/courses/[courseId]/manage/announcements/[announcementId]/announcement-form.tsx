"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteAnnouncement, saveAnnouncement, type AnnouncementInput } from "@/app/actions/announcements";
import type { ActionResult } from "@/app/actions/result";

const EMPTY = { title: "", body: "", pinned: false, assignmentId: "" };

type Initial = Omit<AnnouncementInput, "courseId" | "id"> & { id: string };

export function AnnouncementForm({ courseId, assignments, initial }: { courseId: string; assignments: { id: string; title: string }[]; initial: Initial | null }) {
  const router = useRouter();
  // 離開的頁面會留在文件裡，欄位 id 要各自不同，標籤才不會對到別頁的欄位
  const uid = useId();
  const [v, setV] = useState(() => (initial ? { title: initial.title, body: initial.body, pinned: initial.pinned, assignmentId: initial.assignmentId } : EMPTY));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult>) => {
    setError(null);
    start(async () => {
      const r = await action();
      if (!r.ok) return setError(r.error);
      if (!initial) setV(EMPTY); // Next.js 會保留離開頁面的狀態，不清空的話下次發布會看到上一則
      router.push(`/courses/${courseId}/manage/announcements`);
    });
  };

  return (
    <form
      className="card space-y-4 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveAnnouncement({ ...v, id: initial?.id, courseId }));
      }}
    >
      <div>
        <label className="label" htmlFor={`${uid}-title`}>公告標題</label>
        <input id={`${uid}-title`} className="input" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={200} required />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-body`}>內容（可留空；網址會自動變成連結）</label>
        <textarea id={`${uid}-body`} className="input min-h-40" value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} maxLength={20000} />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-assignmentId`}>相關任務</label>
        <select id={`${uid}-assignmentId`} className="input" value={v.assignmentId} onChange={(e) => setV({ ...v, assignmentId: e.target.value })}>
          <option value="">不連到任務</option>
          {assignments.map((a) => (
            <option key={a.id} value={a.id}>{a.title}</option>
          ))}
        </select>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.pinned} onChange={(e) => setV({ ...v, pinned: e.target.checked })} className="size-4 accent-[var(--accent)]" />
        置頂
      </label>
      {initial && <p className="text-xs text-ink-soft">修改後不會重新通知已經看過的學生；需要提醒時請發布新公告。</p>}

      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{error}</p>}

      <div className="flex flex-wrap gap-3">
        <button className="btn-primary px-6" disabled={pending}>{pending ? "處理中…" : initial ? "儲存公告" : "發布公告"}</button>
        {initial && (
          <button
            type="button"
            className="btn-danger ml-auto"
            disabled={pending}
            onClick={() => {
              if (window.confirm("確定刪除這則公告？刪除後無法復原。")) run(() => deleteAnnouncement(courseId, initial.id));
            }}
          >
            刪除公告
          </button>
        )}
      </div>
    </form>
  );
}
