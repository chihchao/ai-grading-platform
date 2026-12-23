import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "../../../back-link";
import { TalkThread } from "../talk-thread";

export default function Page({ params }: PageProps<"/courses/[courseId]/guild/talk/[postId]">) {
  return (
    <Suspense fallback={<PageLoading label="正在翻開文章…" />}>
      <div className="mx-auto max-w-2xl space-y-6">
        <BackLink params={params} />
        <TalkThread params={params} />
      </div>
    </Suspense>
  );
}
