import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "../../back-link";
import { TalkBoard } from "./talk-board";

export default function Page({ params, searchParams }: PageProps<"/courses/[courseId]/guild/talk">) {
  return (
    <Suspense fallback={<PageLoading label="正在翻開留言板…" />}>
      <div className="mx-auto max-w-2xl space-y-6">
        <BackLink params={params} />
        <TalkBoard params={params} searchParams={searchParams} />
      </div>
    </Suspense>
  );
}
