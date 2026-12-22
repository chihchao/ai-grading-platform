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
        className="h-3 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="升級進度"
      >
        <div className="h-full rounded-full bg-gradient-to-r from-accent to-gold transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ProfileCard({ profile, nickname }: { profile: PlayerProfile; nickname: string }) {
  return (
    <section className="card p-5">
      <div className="flex items-center gap-4">
        <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-accent-soft text-3xl" aria-hidden>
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

/** 能力值與徽章 */
export function Achievements({ profile }: { profile: PlayerProfile }) {
  const stats = Object.entries(profile.stats).sort((a, b) => b[1] - a[1]);
  const maxStat = Math.max(50, ...stats.map(([, v]) => v));
  return (
    <>
      <h3 className="heading mt-5 mb-2 text-base">能力值</h3>
      {stats.length === 0 ? (
        <p className="text-sm text-ink-soft">完成任務後，AI 會依任務培養的能力替你加點。</p>
      ) : (
        <ul className="space-y-2">
          {stats.map(([name, value]) => (
            <li key={name}>
              <div className="flex justify-between text-sm">
                <span>{name}</span>
                <span className="tabular-nums text-ink-soft">{value}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-info" style={{ width: `${Math.min(100, (value / maxStat) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3 className="heading mt-5 mb-2 text-base">成就徽章</h3>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {BADGE_CATALOG.map((b) => {
          const earned = profile.badges.includes(b.id);
          return (
            <li
              key={b.id}
              title={`${b.name}：${b.desc}${earned ? "" : "（未取得）"}`}
              className={`grid aspect-square place-items-center rounded-xl border text-2xl ${
                earned ? "border-gold/60 bg-accent-soft" : "border-line bg-surface-2 opacity-35 grayscale"
              }`}
            >
              <span aria-hidden>{b.icon}</span>
              <span className="sr-only">
                {b.name}
                {earned ? "（已取得）" : "（未取得）"}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
