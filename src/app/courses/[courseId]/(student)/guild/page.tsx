import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "../back-link";
import { GuildBoard } from "./guild-board";

export default function Page({ params }: PageProps<"/courses/[courseId]/guild">) {
  return (
    <Suspense fallback={<PageLoading label="正在推開公會大門…" />}>
      <div className="mx-auto max-w-2xl space-y-6">
        <BackLink params={params} />
        <GuildBoard params={params} />
      </div>
    </Suspense>
  );
}
