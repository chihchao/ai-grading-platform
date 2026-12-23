/** 公會交流的型別與顯示規則（SPEC 5.6）。誰看得到什麼由資料庫函式決定，這裡只決定畫面上出現哪些操作 */

export const TALK_PAGE_SIZE = 20;

export type TalkPost = {
  id: string;
  title: string;
  /** 列表只有開頭幾句 */
  body: string;
  nickname: string | null;
  by_teacher: boolean;
  is_mine: boolean;
  /** 真實姓名與 email 只有教師拿得到 */
  real_name: string | null;
  email: string | null;
  assignment_id: string | null;
  pinned: boolean;
  locked: boolean;
  hidden: boolean;
  solved: boolean;
  deleted: boolean;
  created_at: string;
  edited_at: string | null;
  last_reply_at: string;
  reply_count: number;
  unread_replies: number;
  is_new: boolean;
};

export type TalkReply = Pick<TalkPost, "id" | "body" | "nickname" | "by_teacher" | "is_mine" | "real_name" | "email" | "hidden" | "created_at" | "edited_at" | "is_new">;

/** 與資料庫函式的檢查一致，避免出現按了一定失敗的按鈕 */
export function postAbilities(post: Pick<TalkPost, "is_mine" | "deleted" | "locked" | "hidden">, isTeacher: boolean) {
  const open = !post.locked && !post.hidden;
  return {
    reply: !post.deleted && !post.locked && (!post.hidden || isTeacher),
    edit: post.is_mine && !post.deleted && (open || isTeacher),
    editReplies: open || isTeacher,
    remove: post.is_mine && !post.deleted,
    solve: !post.deleted && (post.is_mine || isTeacher),
    moderate: isTeacher && !post.deleted,
  };
}

/** 網址上的頁碼；看不懂的一律當第一頁 */
export function parsePage(value: string | string[] | undefined): number {
  const n = typeof value === "string" && /^\d{1,5}$/.test(value) ? Number(value) : 1;
  return Math.max(1, n);
}

export function talkHref(courseId: string, query: { quest?: string | null; page?: number } = {}): string {
  const q = new URLSearchParams();
  if (query.quest) q.set("quest", query.quest);
  if (query.page && query.page > 1) q.set("page", String(query.page));
  const s = q.toString();
  return `/courses/${courseId}/guild/talk${s ? `?${s}` : ""}`;
}

export function formatTalkTime(iso: string): string {
  return new Date(iso).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "short", timeStyle: "short" });
}
