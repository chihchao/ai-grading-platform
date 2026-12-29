"use client";

import { useState, type ReactNode } from "react";
import { Markdown } from "./markdown";

/** 支援 Markdown 的多行輸入，可以切換預覽 */
export function MarkdownInput({
  id,
  label,
  value,
  onChange,
  className = "",
  ...props
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  maxLength?: number;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [on, setOn] = useState(false);
  const empty = !value.trim();
  const preview = on && !empty; // 送出後清空就回到編輯
  return (
    <div>
      <div className="mb-1.5 flex items-end gap-3">
        <label className="label mb-0 min-w-0 flex-1" htmlFor={id}>{label}</label>
        <button type="button" className="btn-ghost shrink-0 px-2.5 py-1 text-xs" aria-pressed={preview} disabled={empty} onClick={() => setOn(!preview)}>
          {preview ? "繼續編輯" : "預覽"}
        </button>
      </div>
      <textarea {...props} id={id} className={`input ${className}`} hidden={preview} value={value} onChange={(e) => onChange(e.target.value)} />
      {preview && (
        <div role="region" aria-label="預覽" className="rounded-xl border border-dashed border-line bg-surface p-3">
          <Markdown text={value} className="text-[15px] leading-relaxed" />
        </div>
      )}
      <p className="mt-1 text-xs text-ink-soft">支援 Markdown，例如 **粗體**、- 清單、# 標題；程式碼請用 ``` 前後包起來。</p>
    </div>
  );
}
