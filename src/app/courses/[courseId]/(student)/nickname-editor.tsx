"use client";

import { useId, useState, useTransition } from "react";
import { setNickname } from "@/app/actions/courses";

export function NicknameEditor({ courseId, nickname }: { courseId: string; nickname: string }) {
  const inputId = useId();
  const [value, setValue] = useState(nickname);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await setNickname(courseId, value);
          setMsg(r.ok ? { ok: true, text: "已更新暱稱" } : { ok: false, text: r.error });
        });
      }}
    >
      <label className="label" htmlFor={inputId}>
        在這門課的暱稱（排行榜顯示）
      </label>
      <div className="flex gap-2">
        <input id={inputId} className="input" value={value} onChange={(e) => setValue(e.target.value)} maxLength={20} required />
        <button className="btn-ghost shrink-0" disabled={pending || value.trim() === nickname}>
          {pending ? "儲存中…" : "儲存"}
        </button>
      </div>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p>}
    </form>
  );
}
