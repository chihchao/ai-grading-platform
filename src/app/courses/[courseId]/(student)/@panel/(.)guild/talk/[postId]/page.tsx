import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { TalkThread } from "../../../../guild/talk/talk-thread";

export default function Page({ params }: { params: Promise<{ courseId: string; postId: string }> }) {
  return (
    <Suspense fallback={<PageLoading label="正在翻開文章…" />}>
      <TalkThread params={params} />
    </Suspense>
  );
}
