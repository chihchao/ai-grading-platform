import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { ManageTabs } from "./tabs";

async function Header({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  return (
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink-soft">教師後台{ctx.course.archived_at && " · 已封存（學生看不到）"}</p>
        <h1 className="heading truncate text-3xl">{ctx.course.name}</h1>
      </div>
      {!ctx.course.archived_at && (
        <Link href={`/courses/${courseId}`} className="btn-ghost">
          以學生視角查看
        </Link>
      )}
    </div>
  );
}

export default function ManageLayout({ children, params }: LayoutProps<"/courses/[courseId]/manage">) {
  return (
    <div>
      <Suspense>
        <Header params={params} />
      </Suspense>
      <Suspense fallback={<div className="h-10 border-b border-line" />}>
        <ManageTabs />
      </Suspense>
      <div className="mt-6">{children}</div>
    </div>
  );
}
