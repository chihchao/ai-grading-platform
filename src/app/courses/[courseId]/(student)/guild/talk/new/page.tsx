import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "../../../back-link";
import { NewPost } from "../new-post";

export default function Page({ params, searchParams }: PageProps<"/courses/[courseId]/guild/talk/new">) {
  return (
    <Suspense fallback={<PageLoading label="正在準備紙筆…" />}>
      <div className="mx-auto max-w-2xl space-y-6">
        <BackLink params={params} />
        <NewPost params={params} searchParams={searchParams} />
      </div>
    </Suspense>
  );
}
