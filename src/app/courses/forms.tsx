"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCourse, joinCourse } from "@/app/actions/courses";

export function JoinCourseForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await joinCourse(code);
          if (r.ok) router.push(`/courses/${r.data.courseId}`);
          else setError(r.error);
        });
      }}
    >
      <h2 className="heading text-lg">🔑 輸入課程代碼</h2>
      <p className="mb-3 text-sm text-ink-soft">向老師索取 6 碼代碼，輸入後就能加入課程。</p>
      <div className="flex gap-2">
        <input
          className="input font-mono text-lg tracking-[0.3em] uppercase"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
          placeholder="ABC234"
          aria-label="課程代碼"
          autoComplete="off"
          required
        />
        <button className="btn-primary shrink-0" disabled={pending || code.length < 6}>
          {pending ? "加入中…" : "加入"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      )}
    </form>
  );
}

export function CreateCourseForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await createCourse({ name, term });
          if (r.ok) router.push(`/courses/${r.data.courseId}/manage`);
          else setError(r.error);
        });
      }}
    >
      <h2 className="heading text-lg">🏗️ 建立新課程</h2>
      <p className="mb-3 text-sm text-ink-soft">建立後會產生課程代碼，發給學生就能加入。</p>
      <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="課程名稱" aria-label="課程名稱" maxLength={100} required />
        <input className="input" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="學期（選填）" aria-label="學期" maxLength={50} />
        <button className="btn-primary" disabled={pending || !name.trim()}>
          {pending ? "建立中…" : "建立"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      )}
    </form>
  );
}
