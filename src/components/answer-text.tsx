"use client";

import { useState } from "react";
import { Markdown } from "./markdown";

/** 學生的文字作答。沒有用 ``` 包起來的程式碼會被當成 Markdown，所以保留看原文的切換 */
export function AnswerText({ text }: { text: string }) {
  const [raw, setRaw] = useState(false);
  return (
    <div className="mt-2">
      <div className="mb-1.5 flex justify-end">
        <button type="button" className="btn-ghost px-2.5 py-1 text-xs" aria-pressed={raw} onClick={() => setRaw(!raw)}>
          {raw ? "看排版後的內容" : "看原文"}
        </button>
      </div>
      <div className="max-h-96 overflow-auto rounded-xl bg-surface-2 p-3">
        {raw ? <pre className="text-xs break-words whitespace-pre-wrap">{text}</pre> : <Markdown text={text} className="text-sm leading-relaxed" />}
      </div>
    </div>
  );
}
