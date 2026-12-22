"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions/result";

/** 呼叫 Server Action 的按鈕：處理等待狀態、確認視窗與錯誤訊息 */
export function ActionButton({
  action,
  children,
  className = "btn-ghost",
  confirm,
  onDone,
}: {
  action: () => Promise<ActionResult<unknown>>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  onDone?: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setError(null);
          start(async () => {
            const r = await action();
            if (!r.ok) setError(r.error);
            else onDone?.();
          });
        }}
      >
        {pending ? "處理中…" : children}
      </button>
      {error && (
        <span role="alert" className="text-xs text-bad">
          {error}
        </span>
      )}
    </span>
  );
}
