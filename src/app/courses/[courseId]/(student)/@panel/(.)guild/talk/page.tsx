import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { TalkBoard } from "../../../guild/talk/talk-board";

export default function Page({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PageLoading label="正在翻開留言板…" />}>
      <TalkBoard params={params} searchParams={searchParams} />
    </Suspense>
  );
}
