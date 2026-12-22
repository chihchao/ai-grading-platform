"use client";

import { useState } from "react";
import { getFileUrl } from "@/app/actions/submissions";

/** 點了才向伺服器要 10 分鐘有效的簽名網址，避免頁面上留著長期有效的連結 */
export function FileLink({ path, name }: { path: string; name: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="text-info underline-offset-2 hover:underline"
        onClick={async () => {
          setError(null);
          const r = await getFileUrl(path);
          if (r.ok) window.open(r.data.url, "_blank", "noopener,noreferrer");
          else setError(r.error);
        }}
      >
        📎 {name}
      </button>
      {error && <span className="ml-2 text-xs text-bad">{error}</span>}
    </>
  );
}
