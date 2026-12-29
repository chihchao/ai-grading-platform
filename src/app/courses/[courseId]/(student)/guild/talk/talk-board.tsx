import { markdownToText } from "@/lib/markdown";
import { notFound } from "next/navigation";
import { z } from "zod";
import { markTalkRead } from "@/app/actions/guild-talk";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, getTalkPosts, getTalkSummary } from "@/lib/data";
import { formatTalkTime, parsePage, talkHref } from "@/lib/guild-talk";
import { PanelLink } from "../../panel-link";
import { GuildHeader } from "../guild-header";
import { Author } from "./author";
import { MarkRead, NewMark } from "./read-marks";
import { TalkClosed } from "./talk-closed";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** 交流的文章列表；完整頁面與側邊面板共用 */
export async function TalkBoard({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Search }) {
  const [{ courseId }, query] = await Promise.all([params, searchParams]);
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  if (!ctx.course.guild_talk_enabled && !ctx.isTeacher) return <TalkClosed ctx={ctx} />;

  const page = parsePage(query.page);
  const quest = z.uuid().safeParse(query.quest).data ?? null;
  const openedAt = new Date().toISOString(); // 讀取之後才發表的文章仍算新的
  const [{ posts, hasNext }, summary, assignments] = await Promise.all([getTalkPosts(courseId, quest, page), getTalkSummary(courseId), getAssignments(courseId)]);
  const quests = new Map(assignments.map((a) => [a.id, a]));
  const questOpen = !quest || ctx.isTeacher || quests.get(quest)?.discussion_enabled;

  return (
    <div className="space-y-4">
      {/* 只看單一任務時沒看到其他文章，不能算讀過 */}
      {!quest && <MarkRead pending={summary.hasNew} onRead={markTalkRead.bind(null, courseId, openedAt)} />}
      <GuildHeader
        ctx={ctx}
        tab="talk"
        view={`${quest}:${page}`}
        action={
          questOpen && (
            <PanelLink href={`/courses/${courseId}/guild/talk/new${quest ? `?quest=${quest}` : ""}`} className="btn-primary px-3 py-1.5">
              發表文章
            </PanelLink>
          )
        }
      />
      {!ctx.course.guild_talk_enabled && <p className="card p-3 text-sm text-ink-soft">交流已關閉，目前只有教師看得到。可以在後台的課程設定重新開放。</p>}
      {quest && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="min-w-0 break-words">
            只顯示「{quests.get(quest)?.title ?? "已刪除的任務"}」的討論
          </span>
          <PanelLink href={talkHref(courseId)} className="text-accent underline">
            看全部文章
          </PanelLink>
        </div>
      )}
      {!questOpen && <p className="card p-3 text-sm text-ink-soft">這個任務目前不開放討論。</p>}

      {posts.length === 0 ? (
        questOpen && <p className="card p-6 text-center text-sm text-ink-soft">{page > 1 ? "沒有更多文章了。" : "還沒有人發表文章。卡關了或有想法，都可以在這裡聊聊。"}</p>
      ) : (
        <ul className="space-y-3">
          {posts.map((p) => (
            <li key={p.id}>
              <PanelLink
                href={`${talkHref(courseId)}/${p.id}`}
                className={`card block p-4 transition hover:border-accent ${p.pinned ? "border-gold/60" : ""} ${p.hidden || p.deleted ? "opacity-70" : ""}`}
              >
                <span className="flex flex-wrap items-center gap-1.5 empty:hidden">
                  {p.pinned && <span className="chip bg-accent-soft text-accent">📌 置頂</span>}
                  {!quest && <NewMark isNew={p.is_new} />}
                  {p.unread_replies > 0 && <span className="chip bg-bad text-white">{p.unread_replies} 則新回覆</span>}
                  {p.solved && <span className="chip bg-good-soft text-good">✓ 已解決</span>}
                  {p.locked && <span className="chip bg-surface-2 text-ink-soft">🔒 已鎖定</span>}
                  {p.hidden && <span className="chip bg-surface-2 text-ink-soft">已隱藏</span>}
                </span>
                <span className="heading mt-1 block text-lg leading-snug break-words">{p.title}</span>
                {p.body && <span className="mt-1 line-clamp-2 text-sm break-words text-ink-soft">{markdownToText(p.body)}</span>}
                {p.assignment_id && !quest && quests.has(p.assignment_id) && (
                  <span className="mt-1.5 block truncate text-xs text-ink-soft">
                    📜 {quests.get(p.assignment_id)!.title}
                    {!quests.get(p.assignment_id)!.discussion_enabled && "（討論已關閉，學生看不到）"}
                  </span>
                )}
                <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
                  {!p.deleted && <Author by={p} />}
                  <span>{formatTalkTime(p.last_reply_at)}</span>
                  <span className="ml-auto">💬 {p.reply_count}</span>
                </span>
              </PanelLink>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || hasNext) && (
        <nav aria-label="文章分頁" className="flex items-center justify-between gap-3 text-sm">
          {page > 1 ? (
            <PanelLink href={talkHref(courseId, { quest, page: page - 1 })} className="btn-ghost px-3 py-1.5">
              ← 較新
            </PanelLink>
          ) : (
            <span />
          )}
          <span className="text-ink-soft">第 {page} 頁</span>
          {hasNext ? (
            <PanelLink href={talkHref(courseId, { quest, page: page + 1 })} className="btn-ghost px-3 py-1.5">
              較舊 →
            </PanelLink>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
