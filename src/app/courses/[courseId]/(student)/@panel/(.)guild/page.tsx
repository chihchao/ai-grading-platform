import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { GuildBoard } from "../../guild/guild-board";

export default function Page({ params }: { params: Promise<{ courseId: string }> }) {
  return (
    <Suspense fallback={<PageLoading label="正在推開公會大門…" />}>
      <GuildBoard params={params} />
    </Suspense>
  );
}
