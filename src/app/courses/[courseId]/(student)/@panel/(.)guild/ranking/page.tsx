import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { RankingBoard } from "../../../guild/ranking/ranking-board";

export default function Page({ params }: { params: Promise<{ courseId: string }> }) {
  return (
    <Suspense fallback={<PageLoading label="正在查看排行榜…" />}>
      <RankingBoard params={params} />
    </Suspense>
  );
}
