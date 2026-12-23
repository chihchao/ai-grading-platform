import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { QuestDetail } from "../../../quests/[assignmentId]/quest-detail";
import { SidePanel } from "../../../side-panel";

/** 在課程頁裡打開任務時走這裡；直接開網址或重新整理則是 quests/[assignmentId] 的完整頁面 */
export default function Page({ params }: { params: Promise<{ courseId: string; assignmentId: string }> }) {
  return (
    <SidePanel label="任務內容">
      <Suspense fallback={<PageLoading label="正在打開任務卷軸…" />}>
        <QuestDetail params={params} />
      </Suspense>
    </SidePanel>
  );
}
