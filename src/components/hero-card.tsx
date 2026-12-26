"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { SceneBoundary, useSceneKey, useStill } from "@/components/island/scene-host";
import { Achievements } from "@/components/profile-card";
import type { PlayerOverview } from "@/lib/rpg";

const AvatarPortrait = dynamic(() => import("@/components/island/avatar-portrait"), { ssr: false });

export type Hero = {
  name: string;
  email: string;
  courseCount: number;
  /** 等級最高的課程 */
  topCourse: string | null;
  overview: PlayerOverview;
};

/** 首頁的角色：外觀與島上相同，配件依等級最高的那門課 */
export function HeroStatus({ hero, show3d }: { hero: Hero; show3d: boolean }) {
  const [failed, setFailed] = useState(false);
  const still = useStill();
  const sceneKey = useSceneKey();
  const { overview } = hero;
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="well relative grid size-18 shrink-0 place-items-center overflow-hidden rounded-2xl text-3xl lg:size-26">
        {show3d && !failed ? (
          <SceneBoundary onFail={() => setFailed(true)}>
            <div className="absolute inset-0">
              <AvatarPortrait key={sceneKey} email={hero.email} level={overview.level} still={still} />
            </div>
          </SceneBoundary>
        ) : (
          "🧙"
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{hero.name}</p>
        <p className="heading truncate text-lg leading-snug">
          Lv.{overview.level} <span className="text-sm text-accent">{overview.title}</span>
        </p>
        {hero.topCourse && <p className="truncate text-xs text-ink-soft">最高等級・{hero.topCourse}</p>}
        <p className="mt-1 text-xs text-ink-soft tabular-nums">
          {hero.courseCount} 門課・完成 {overview.completed} 個任務
          <span className="block">總 XP {overview.totalXp.toLocaleString()}</span>
        </p>
      </div>
    </div>
  );
}

/** 所有課程合計的能力值與徽章 */
export function HeroAchievements({ overview }: { overview: PlayerOverview }) {
  return (
    <>
      <p className="mt-4 text-xs text-ink-soft">以下為所有課程合計，徽章上的數字是在幾門課取得。</p>
      <Achievements profile={{ stats: overview.stats, badges: Object.keys(overview.badges) }} badgeCounts={overview.badges} />
    </>
  );
}
