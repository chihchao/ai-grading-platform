"use client";

import { useState, useTransition } from "react";
import { addTeacher, removeTeacher } from "@/app/actions/teachers";
import { ActionButton } from "@/components/action-button";

export function AddTeacherForm() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card flex flex-wrap gap-2 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addTeacher(email);
          setMsg(r.ok ? { ok: true, text: "已加入教師名單" } : { ok: false, text: r.error });
          if (r.ok) setEmail("");
        });
      }}
    >
      <input type="email" className="input flex-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="教師的 Google 帳號 email" aria-label="教師 email" required />
      <button className="btn-primary" disabled={pending}>
        {pending ? "加入中…" : "加入教師"}
      </button>
      {msg && <p className={`w-full text-sm ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p>}
    </form>
  );
}

export function RemoveTeacherButton({ email }: { email: string }) {
  return (
    <ActionButton className="btn-ghost px-3 py-1.5" confirm={`把 ${email} 移出教師名單？對方已建立的課程不受影響，但不能再建新課程。`} action={() => removeTeacher(email)}>
      移除
    </ActionButton>
  );
}
