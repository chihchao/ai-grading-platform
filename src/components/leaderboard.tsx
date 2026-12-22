import type { LeaderboardRow } from "@/lib/rpg";

const medal = ["🥇", "🥈", "🥉"];

export function Leaderboard({ rows }: { rows: LeaderboardRow[] }) {
  return (
    <section className="card p-5">
      <h2 className="heading mb-3 text-lg">🏆 冒險者排行榜</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-soft">還沒有冒險者上榜。</p>
      ) : (
        <ol className="divide-y divide-line">
          {rows.slice(0, 50).map((r, i) => (
            <li key={i} className={`flex items-center gap-3 py-2 text-sm ${r.isMe ? "font-semibold text-accent" : ""}`}>
              <span className="w-7 text-center tabular-nums">{medal[r.rank - 1] ?? r.rank}</span>
              <span className="min-w-0 flex-1 truncate">
                {r.nickname}
                {r.isMe && "（你）"}
              </span>
              <span className="text-ink-soft">Lv.{r.level}</span>
              <span className="w-16 text-right tabular-nums">{r.totalXp} XP</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
