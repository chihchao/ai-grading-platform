import { markdownToText } from "@/lib/markdown";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAnnouncements } from "@/lib/data";
import { PageLoading } from "@/components/page-loading";

async function AnnouncementsAdmin({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  const { items } = await getAnnouncements(courseId, ctx.user.id);
  const base = `/courses/${courseId}/manage/announcements`;

  return (
    <div className="space-y-4">
      <div className="flex items-center">
        <h2 className="heading text-xl">公告</h2>
        <Link href={`${base}/new`} className="btn-primary ml-auto">
          ＋ 發布公告
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="card p-8 text-center text-ink-soft">還沒有公告。發布後，課程島嶼的冒險者公會上方會出現信封，提醒學生來看。</p>
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">
                  {a.pinned && "📌 "}
                  {a.title}
                </p>
                <p className="truncate text-xs text-ink-soft">
                  {new Date(a.created_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })} 發布{a.body && ` · ${markdownToText(a.body)}`}
                </p>
              </div>
              <Link href={`${base}/${a.id}`} className="btn-ghost px-3 py-1.5">
                編輯
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/manage/announcements">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <AnnouncementsAdmin params={params} />
    </Suspense>
  );
}
