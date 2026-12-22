"use client";

import { useState, useTransition } from "react";
import { addCoTeacher, removeCoTeacher, setStudentRemoved } from "@/app/actions/courses";
import { ActionButton } from "@/components/action-button";

export function MemberActions({ courseId, userId, kind }: { courseId: string; userId: string; kind: "remove" | "restore" | "co-teacher" }) {
  if (kind === "co-teacher") {
    return (
      <ActionButton className="btn-ghost px-3 py-1.5" confirm="確定移除這位協同教師？" action={() => removeCoTeacher(courseId, userId)}>
        移除
      </ActionButton>
    );
  }
  return kind === "remove" ? (
    <ActionButton className="btn-ghost px-3 py-1.5" confirm="確定把這位學生移出課程？紀錄會保留。" action={() => setStudentRemoved(courseId, userId, true)}>
      移出
    </ActionButton>
  ) : (
    <ActionButton className="btn-ghost px-3 py-1.5" action={() => setStudentRemoved(courseId, userId, false)}>
      恢復
    </ActionButton>
  );
}

export function AddCoTeacherForm({ courseId }: { courseId: string }) {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addCoTeacher(courseId, email);
          setMsg(r.ok ? { ok: true, text: "已加入協同教師" } : { ok: false, text: r.error });
          if (r.ok) setEmail("");
        });
      }}
    >
      <input
        type="email"
        className="input max-w-sm"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="教師名單上的 email"
        aria-label="協同教師 email"
        required
      />
      <button className="btn-ghost" disabled={pending}>
        {pending ? "加入中…" : "加入協同教師"}
      </button>
      {msg && <p className={`w-full text-sm ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p>}
    </form>
  );
}
