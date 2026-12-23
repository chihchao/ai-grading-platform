import Link from "next/link";
import { notFound } from "next/navigation";
import { markAnnouncementsRead } from "@/app/actions/announcements";
import { AnnouncementList } from "@/components/announcement-list";
import { newestTime } from "@/lib/announcements";
import { getCourseContext } from "@/lib/auth";
import { getAnnouncements, getAssignments } from "@/lib/data";

/** 冒險者公會的公告；完整頁面與側邊面板共用 */
export async function GuildBoard({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  const [{ items, unread }, assignments] = await Promise.all([getAnnouncements(courseId, ctx.user.id), getAssignments(courseId)]);
  const titles = new Map(assignments.map((a) => [a.id, a.title]));
  const newest = newestTime(items);
  const isUnread = new Set(unread);

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-soft">冒險者公會</p>
          <h1 className="heading text-2xl">📢 公告</h1>
        </div>
        {ctx.isTeacher && (
          <Link href={`/courses/${courseId}/manage/announcements`} className="btn-ghost px-3 py-1.5">
            管理公告
          </Link>
        )}
      </div>
      <AnnouncementList
        items={items.map((a) => ({
          id: a.id,
          title: a.title,
          body: a.body,
          pinned: a.pinned,
          date: new Date(a.created_at).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" }),
          edited: a.updated_at !== a.created_at,
          unread: isUnread.has(a.id),
          quest: a.assignment_id && titles.has(a.assignment_id) ? { title: titles.get(a.assignment_id)!, href: `/courses/${courseId}/quests/${a.assignment_id}` } : null,
        }))}
        onRead={markAnnouncementsRead.bind(null, courseId, newest ?? "")}
      />
    </div>
  );
}
