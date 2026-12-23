import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "../../back-link";
import { QuestDetail } from "./quest-detail";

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
