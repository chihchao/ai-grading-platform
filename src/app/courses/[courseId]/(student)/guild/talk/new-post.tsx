import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments } from "@/lib/data";
import { talkHref } from "@/lib/guild-talk";
import { PanelLink } from "../../panel-link";
import { GuildHeader } from "../guild-header";
import { NewPostForm } from "./post-form";
import { TalkClosed } from "./talk-closed";

export async function NewPost({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ courseId }, { quest }] = await Promise.all([params, searchParams]);
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  if (!ctx.course.guild_talk_enabled && !ctx.isTeacher) return <TalkClosed ctx={ctx} />;
  const quests = (await getAssignments(courseId)).filter((a) => ctx.isTeacher || a.discussion_enabled).map((a) => ({ id: a.id, title: a.title }));
  const questId = quests.find((q) => q.id === quest)?.id ?? "";

  return (
    <div className="space-y-4">
      <GuildHeader ctx={ctx} tab="talk" view="new" />
      <PanelLink href={talkHref(courseId, { quest: questId })} className="inline-block text-sm text-ink-soft hover:text-accent">
        ← 文章列表
      </PanelLink>
      <NewPostForm key={questId} courseId={courseId} quests={quests} questId={questId} />
    </div>
  );
}
