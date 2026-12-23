import type { ReactNode } from "react";
import { getAnnouncements, getTalkSummary } from "@/lib/data";
import type { CourseContext } from "@/lib/auth";
import { talkHref } from "@/lib/guild-talk";
import { PanelLink } from "../panel-link";
import { ScrollReset } from "./talk/read-marks";

/** 公會面板的標題與「公告／交流／排行榜」分頁 */
export async function GuildHeader({ ctx, tab, view, action }: { ctx: CourseContext; tab: "news" | "talk" | "ranking"; /** 目前畫面的代號，換畫面時捲回最上方 */ view: string; action?: ReactNode }) {
  const courseId = ctx.course.id;
  const [{ unread }, talk] = await Promise.all([getAnnouncements(courseId, ctx.user.id), getTalkSummary(courseId)]);
  const tabClass = (on: boolean) =>
    `flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${on ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"}`;

  return (
    <header className="space-y-2">
      <ScrollReset key={view} />
      <div className="flex items-end gap-3">
        <h1 className="heading min-w-0 flex-1 text-2xl">🏰 冒險者公會</h1>
        {action}
      </div>
      <nav aria-label="公會分頁" className="flex border-b border-line">
        <PanelLink href={`/courses/${courseId}/guild`} aria-current={tab === "news" ? "page" : undefined} className={tabClass(tab === "news")}>
          📢 公告
          {unread.length > 0 && (
            <span className="chip bg-bad px-1.5 text-white" aria-label={`${unread.length} 則新公告`}>
              {unread.length}
            </span>
          )}
        </PanelLink>
        <PanelLink href={talkHref(courseId)} aria-current={tab === "talk" ? "page" : undefined} className={tabClass(tab === "talk")}>
          💬 交流
          {talk.unreadReplies > 0 ? (
            <span className="chip bg-bad px-1.5 text-white" aria-label={`${talk.unreadReplies} 則新回覆`}>
              {talk.unreadReplies}
            </span>
          ) : (
            talk.hasNew && <span role="img" aria-label="有新文章" className="size-2 rounded-full bg-bad" />
          )}
        </PanelLink>
        {ctx.course.leaderboard_enabled && (
          <PanelLink href={`/courses/${courseId}/guild/ranking`} aria-current={tab === "ranking" ? "page" : undefined} className={tabClass(tab === "ranking")}>
            🏆 排行榜
          </PanelLink>
        )}
      </nav>
    </header>
  );
}
