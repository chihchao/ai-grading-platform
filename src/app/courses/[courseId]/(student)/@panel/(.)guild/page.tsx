import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { GuildBoard } from "../../guild/guild-board";
import { SidePanel } from "../../side-panel";

/** 在課程頁裡走進公會時走這裡；直接開網址則是 guild 的完整頁面 */
export default function Page({ params }: { params: Promise<{ courseId: string }> }) {
  return (
    <SidePanel label="冒險者公會">
      <Suspense fallback={<PageLoading label="正在推開公會大門…" />}>
        <GuildBoard params={params} />
      </Suspense>
    </SidePanel>
  );
}
