import type { TalkReply } from "@/lib/guild-talk";

/** 同學只看到暱稱；教師另外看得到真實姓名與 email */
export function Author({ by }: { by: Pick<TalkReply, "nickname" | "by_teacher" | "is_mine" | "real_name" | "email"> }) {
  return (
    <>
      <span className="font-medium text-ink">{by.nickname ?? "已離開的成員"}</span>
      {by.by_teacher && <span className="chip bg-info-soft text-info">教師</span>}
      {by.is_mine && <span>（我）</span>}
      {by.email && !by.is_mine && (
        <span className="break-all">
          {by.real_name && `${by.real_name} · `}
          {by.email}
        </span>
      )}
    </>
  );
}
