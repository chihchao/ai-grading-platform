"use client";

import { useState, useTransition } from "react";
import { clearTeacherScore, setTeacherScore } from "@/app/actions/submissions";
import { ActionButton } from "./action-button";

/** 教師手動改分：教師分數取代 AI 分數計入成績，AI 原分數保留（SPEC 3.5） */
export function TeacherScoreForm({
  submissionId,
  maxScore,
  aiScore,
  teacherScore,
  teacherComment,
}: {
  submissionId: string;
  maxScore: number;
  aiScore: number | null;
  teacherScore: number | null;
  teacherComment: string;
}) {
  const [score, setScore] = useState(String(teacherScore ?? aiScore ?? ""));
  const [comment, setComment] = useState(teacherComment);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="card space-y-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          const r = await setTeacherScore({ submissionId, score: Number(score), comment });
          setMsg(r.ok ? { ok: true, text: "已儲存" } : { ok: false, text: r.error });
        });
      }}
    >
      <h2 className="heading text-lg">✏️ 教師改分</h2>
      <p className="text-sm text-ink-soft">
        儲存後以教師分數計算成績與 XP，學生看得到分數與說明。能力評價仍採用 AI 的結果。
        {aiScore !== null && `AI 原評 ${aiScore} 分。`}
      </p>
      <div>
        <label className="label" htmlFor="teacher-score">
          分數（0–{maxScore}）
        </label>
        <input
          id="teacher-score"
          type="number"
          className="input max-w-40"
          min={0}
          max={maxScore}
          step={0.1}
          required
          value={score}
          onChange={(e) => setScore(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="teacher-comment">
          說明（選填，學生看得到）
        </label>
        <textarea id="teacher-comment" className="input min-h-20" maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={pending}>
          {pending ? "儲存中…" : "儲存分數"}
        </button>
        {teacherScore !== null && aiScore !== null && (
          <ActionButton
            confirm="還原後會刪除教師分數與說明，改回 AI 分數。確定嗎？"
            action={() => clearTeacherScore(submissionId)}
            onDone={() => {
              setScore(String(aiScore));
              setComment("");
              setMsg(null);
            }}
          >
            還原 AI 分數
          </ActionButton>
        )}
        {msg && (
          <span role="status" className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`}>
            {msg.text}
          </span>
        )}
      </div>
    </form>
  );
}
