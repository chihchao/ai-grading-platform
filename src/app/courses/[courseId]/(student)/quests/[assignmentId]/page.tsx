import { Suspense } from "react";
import Link from "next/link";
import { PageLoading } from "@/components/page-loading";
import { QuestDetail } from "./quest-detail";

async function BackLink({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return (
    <Link href={`/courses/${courseId}`} className="inline-block text-sm text-ink-soft hover:text-accent">
      ← 回到課程
    </Link>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/quests/[assignmentId]">) {
  return (
    <Suspense fallback={<PageLoading label="正在打開任務卷軸…" />}>
      <div className="space-y-6">
        <BackLink params={params} />
        <QuestDetail params={params} />
      </div>
    </Suspense>
  );
}
