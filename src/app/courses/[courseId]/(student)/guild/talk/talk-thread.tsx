import { notFound } from "next/navigation";
import { z } from "zod";
import { markTalkRepliesRead } from "@/app/actions/guild-talk";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, getTalkThread } from "@/lib/data";
import { formatTalkTime, postAbilities, talkHref } from "@/lib/guild-talk";
import { PanelLink } from "../../panel-link";
import { GuildHeader } from "../guild-header";
import { Author } from "./author";
import { MarkRead, NewMark } from "./read-marks";
import { TalkClosed } from "./talk-closed";
import { PostCard, ReplyCard, ReplyForm } from "./thread-views";

/** 一篇文章與底下的回覆；完整頁面與側邊面板共用 */
export async function TalkThread({ params }: { params: Promise<{ courseId: string; postId: string }> }) {
  const { courseId, postId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  if (!ctx.course.guild_talk_enabled && !ctx.isTeacher) return <TalkClosed ctx={ctx} />;

  const [thread, assignments] = await Promise.all([z.uuid().safeParse(postId).success ? getTalkThread(courseId, postId) : null, getAssignments(courseId)]);
  const header = (
    <>
      <GuildHeader ctx={ctx} tab="talk" view={postId} />
      <PanelLink href={talkHref(courseId)} className="inline-block text-sm text-ink-soft hover:text-accent">
        ← 文章列表
      </PanelLink>
    </>
  );
  if (!thread) {
    return (
      <div className="space-y-4">
        {header}
        <p className="card p-6 text-center text-sm text-ink-soft">找不到這篇文章，可能已經被刪除或隱藏。</p>
      </div>
    );
  }

  const { post, replies } = thread;
  const can = postAbilities(post, ctx.isTeacher);
  const quest = assignments.find((a) => a.id === post.assignment_id);
  const lastReply = replies.at(-1)?.created_at ?? post.created_at;

  return (
    <div className="space-y-4">
      <MarkRead pending={post.unread_replies > 0} onRead={markTalkRepliesRead.bind(null, post.id, lastReply)} />
      {header}
      <PostCard
        key={post.id}
        courseId={courseId}
        post={{
          id: post.id,
          title: post.title,
          body: post.body,
          assignmentId: post.assignment_id ?? "",
          pinned: post.pinned,
          locked: post.locked,
          hidden: post.hidden,
          solved: post.solved,
          deleted: post.deleted,
        }}
        can={can}
        quests={can.edit ? assignments.filter((a) => ctx.isTeacher || a.discussion_enabled).map((a) => ({ id: a.id, title: a.title })) : []}
        quest={quest ? { title: quest.title, href: `/courses/${courseId}/quests/${quest.id}` } : null}
        meta={
          <>
            {!post.deleted && <Author by={post} />}
            <span>
              {formatTalkTime(post.created_at)}
              {post.edited_at && !post.deleted && "（已編輯）"}
            </span>
          </>
        }
      />
      <section aria-label="回覆" className="space-y-3">
        <h2 className="heading text-lg">回覆（{post.reply_count}）</h2>
        {replies.map((r) => (
          <ReplyCard
            key={r.id}
            reply={{ id: r.id, body: r.body, hidden: r.hidden }}
            canEdit={r.is_mine && can.editReplies && !post.deleted && (!r.hidden || ctx.isTeacher)}
            canDelete={r.is_mine}
            canHide={ctx.isTeacher}
            meta={
              <>
                <NewMark isNew={r.is_new} />
                <Author by={r} />
                <span>
                  {formatTalkTime(r.created_at)}
                  {r.edited_at && "（已編輯）"}
                </span>
              </>
            }
          />
        ))}
        {can.reply ? (
          <ReplyForm key={post.id} postId={post.id} />
        ) : (
          <p className="text-sm text-ink-soft">{post.deleted ? "文章已刪除，不能再回覆。" : post.locked ? "🔒 老師已鎖定這篇文章，不能再回覆。" : "這篇文章目前不能回覆。"}</p>
        )}
      </section>
    </div>
  );
}
