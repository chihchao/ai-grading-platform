import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "../../back-link";
import { RankingBoard } from "./ranking-board";

export default function Page({ params }: PageProps<"/courses/[courseId]/guild/ranking">) {
  return (
    <Suspense fallback={<PageLoading label="正在查看排行榜…" />}>
      <div className="mx-auto max-w-2xl space-y-6">
        <BackLink params={params} />
        <RankingBoard params={params} />
      </div>
    </Suspense>
  );
}
