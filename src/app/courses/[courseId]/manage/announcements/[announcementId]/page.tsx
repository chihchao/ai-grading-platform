import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAnnouncements, getAssignments } from "@/lib/data";
import { PageLoading } from "@/components/page-loading";
import { AnnouncementForm } from "./announcement-form";

async function Editor({ params }: { params: Promise<{ courseId: string; announcementId: string }> }) {
  const { courseId, announcementId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  const isNew = announcementId === "new";
  const [{ items }, assignments] = await Promise.all([getAnnouncements(courseId, ctx.user.id), getAssignments(courseId)]);
  const a = isNew ? null : items.find((x) => x.id === announcementId);
  if (!isNew && !a) notFound();

  return (
    <div className="space-y-4">
      <Link href={`/courses/${courseId}/manage/announcements`} className="text-sm text-ink-soft hover:text-accent">
        ← 公告列表
      </Link>
      <h2 className="heading text-2xl">{isNew ? "發布公告" : "編輯公告"}</h2>
      <AnnouncementForm
        courseId={courseId}
        assignments={assignments.map((x) => ({ id: x.id, title: x.title }))}
        initial={a ? { id: a.id, title: a.title, body: a.body, pinned: a.pinned, assignmentId: a.assignment_id ?? "" } : null}
      />
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/manage/announcements/[announcementId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Editor params={params} />
    </Suspense>
  );
}
