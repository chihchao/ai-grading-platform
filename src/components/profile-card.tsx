import { BADGE_CATALOG, type PlayerProfile } from "@/lib/rpg";

export function XpBar({ profile }: { profile: PlayerProfile }) {
  const pct = Math.round(profile.progress * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-ink-soft">
        <span>XP {profile.totalXp.toLocaleString()}</span>
        <span>下一級 {profile.nextLevelXp.toLocaleString()}</span>
      </div>
      <div
        className="groove h-4.5"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="升級進度"
      >
        <div className="rod bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ProfileCard({ profile, nickname }: { profile: PlayerProfile; nickname: string }) {
  return (
    <section className="card p-5">
      <div className="flex items-center gap-4">
        <div className="grid size-16 shrink-0 place-items-center medal rounded-2xl text-3xl" aria-hidden>
          🧙
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm text-ink-soft">{nickname}</p>
          <p className="heading text-2xl">
            Lv.{profile.level} <span className="text-lg text-accent">{profile.title}</span>
          </p>
        </div>
      </div>
      <div className="mt-4">
        <XpBar profile={profile} />
      </div>
      <Achievements profile={profile} />
    </section>
  );
}

/** 能力值與徽章；badgeCounts 是跨課程總覽時各徽章在幾門課拿到 */
export function Achievements({ profile, badgeCounts }: { profile: Pick<PlayerProfile, "stats" | "badges">; badgeCounts?: Record<string, number> }) {
  const stats = Object.entries(profile.stats).sort((a, b) => b[1] - a[1]);
  const maxStat = Math.max(50, ...stats.map(([, v]) => v));
  return (
    <>
      <h3 className="heading mt-5 mb-2 text-base">能力值</h3>
      {stats.length === 0 ? (
        <p className="text-sm text-ink-soft">完成任務後，AI 會依任務培養的能力替你加點。</p>
      ) : (
        <ul className="space-y-3">
          {stats.map(([name, value]) => (
            <li key={name}>
              <div className="flex items-end justify-between text-sm">
                <span>{name}</span>
                <span className="chip bg-info-soft tabular-nums text-info">{value}</span>
              </div>
              <div className="groove mt-1.5 h-4">
                <div className="rod bg-info" style={{ width: `${Math.min(100, (value / maxStat) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3 className="heading mt-5 mb-2 text-base">成就徽章</h3>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(3.5rem,4.25rem))] gap-x-2.5 gap-y-3.5">
        {BADGE_CATALOG.map((b) => {
          const earned = profile.badges.includes(b.id);
          const count = badgeCounts?.[b.id] ?? 0;
          return (
            <li
              key={b.id}
              title={`${b.name}：${b.desc}${earned ? (count ? `（在 ${count} 門課取得）` : "") : "（未取得）"}`}
              className={`relative grid aspect-square place-items-center rounded-full text-2xl ${
                earned ? "medal" : "well *:opacity-35 *:grayscale"
              }`}
            >
              <span aria-hidden>{b.icon}</span>
              <span className="sr-only">
                {b.name}
                {earned ? (count ? `（在 ${count} 門課取得）` : "（已取得）") : "（未取得）"}
              </span>
              {count > 1 && (
                <span aria-hidden className="chip absolute -right-1 -bottom-1 bg-info-soft px-1.5 py-0 text-xs tabular-nums text-info">
                  ×{count}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
