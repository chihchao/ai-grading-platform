"use client";

import { useEffect, useRef, useState } from "react";

/** 打開畫面就算讀過；沒標記成功就維持未讀，下次打開再試 */
export function MarkRead({ pending, onRead }: { pending: boolean; onRead: () => Promise<unknown> }) {
  useEffect(() => {
    if (pending) onRead().catch(() => {});
  }, [pending, onRead]);
  return null;
}

/** 標記讀過之後，這次畫面上仍留著「新」的標記 */
export function NewMark({ isNew }: { isNew: boolean }) {
  const [fresh] = useState(isNew);
  return isNew || fresh ? <span className="chip bg-bad-soft text-bad">新</span> : null;
}

/** 側邊面板在分頁與文章之間切換時不會重建，捲動位置要自己回到最上方 */
export function ScrollReset() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 要用大括號：新版瀏覽器的 scrollIntoView 會回傳 Promise，不能當成 effect 的回傳值
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return <div ref={ref} />;
}
