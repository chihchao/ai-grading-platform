import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { NewPost } from "../../../../guild/talk/new-post";

export default function Page({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PageLoading label="正在準備紙筆…" />}>
      <NewPost params={params} searchParams={searchParams} />
    </Suspense>
  );
}
