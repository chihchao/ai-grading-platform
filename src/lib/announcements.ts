/** 公告的純函式（SPEC 5.6）：排序、未讀判斷、內文網址 */

export type Announcement = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  assignment_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** 置頂在前，其餘由新到舊 */
export function sortAnnouncements<T extends Pick<Announcement, "pinned" | "created_at">>(items: T[]): T[] {
  return [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.created_at) - Date.parse(a.created_at));
}

/** 上次讀過之後才發布的公告；自己發布的不算 */
export function unreadIds(items: Pick<Announcement, "id" | "created_at" | "created_by">[], readAt: string | null, userId: string): string[] {
  const since = readAt ? Date.parse(readAt) : -Infinity;
  return items.filter((a) => a.created_by !== userId && Date.parse(a.created_at) > since).map((a) => a.id);
}

/** 最新一則的發布時間，標記已讀時用；沒有公告時為 null */
export function newestTime(items: Pick<Announcement, "created_at">[]): string | null {
  return items.reduce<string | null>((max, a) => (max && Date.parse(max) >= Date.parse(a.created_at) ? max : a.created_at), null);
}

export type TextPart = { text: string; href?: string };

/** 把內文裡的 http(s) 網址切出來做成連結；網址後面的標點不算在內 */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"'，。、；：！？（）「」『』【】《》]+/g)) {
    const url = m[0].replace(/[.,;:!?)\]]+$/, "");
    if (!URL.canParse(url)) continue;
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: url, href: url });
    at = m.index + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}
