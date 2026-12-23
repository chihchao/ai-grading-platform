import { notFound } from "next/navigation";
import { Leaderboard } from "@/components/leaderboard";
import { getCourseContext } from "@/lib/auth";
import { getLeaderboard } from "@/lib/data";
import { GuildHeader } from "../guild-header";

/** 公會的排行榜；完整頁面與側邊面板共用 */
export async function RankingBoard({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  return (
    <div className="space-y-4">
      <GuildHeader ctx={ctx} tab="ranking" view="ranking" />
      {ctx.course.leaderboard_enabled ? (
        <Leaderboard rows={await getLeaderboard(courseId, ctx.user.id)} />
      ) : (
        <p className="card p-3 text-sm text-ink-soft">這門課沒有開放排行榜。</p>
      )}
    </div>
  );
}
