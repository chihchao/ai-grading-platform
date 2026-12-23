"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { splitLinks } from "@/lib/announcements";

export type AnnouncementItem = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  /** 已格式化的發布日期 */
  date: string;
  edited: boolean;
  unread: boolean;
  quest: { title: string; href: string } | null;
};

/** 公會裡的公告；打開就算讀過，但這次畫面上仍留著「新」的標記 */
export function AnnouncementList({ items, onRead }: { items: AnnouncementItem[]; onRead: () => Promise<unknown> }) {
  const unread = items.filter((a) => a.unread).map((a) => a.id);
  const [fresh] = useState(() => new Set(unread));
  const hasUnread = unread.length > 0;
  useEffect(() => {
    if (hasUnread) onRead().catch(() => {}); // 沒標記成功就維持未讀，下次打開再試
  }, [hasUnread, onRead]);

  if (items.length === 0) return <p className="card p-6 text-center text-sm text-ink-soft">佈告欄上還沒有公告。</p>;
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className={`card p-5 ${a.pinned ? "border-gold/60" : ""}`}>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
            {a.pinned && <span className="chip bg-accent-soft text-accent">📌 置頂</span>}
            {(a.unread || fresh.has(a.id)) && <span className="chip bg-bad-soft text-bad">新</span>}
            <span>
              {a.date}
              {a.edited && "（已編輯）"}
            </span>
          </div>
          <h2 className="heading mt-1.5 text-lg leading-snug break-words">{a.title}</h2>
          {a.body && (
            <p className="mt-2 text-[15px] leading-relaxed break-words whitespace-pre-wrap">
              {splitLinks(a.body).map((part, i) =>
                part.href ? (
                  <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className="break-all text-info underline">
                    {part.text}
                  </a>
                ) : (
                  part.text
                ),
              )}
            </p>
          )}
          {a.quest && (
            <Link href={a.quest.href} scroll={false} className="btn-ghost mt-3 max-w-full px-3 py-1.5">
              <span className="truncate">前往任務：{a.quest.title}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
