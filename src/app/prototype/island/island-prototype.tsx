"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AnnouncementList, type AnnouncementItem } from "@/components/announcement-list";
import { GradingProvider, useGrading, type GradingApi } from "@/components/grading-provider";
import { GUILD, STATUS_TEXT, type IslandQuest, type QuestStatus } from "@/lib/island/layout";
import type { CrystalResult } from "@/lib/crystal";
import { levelInfo, xpForLevel } from "@/lib/rpg";

const IslandScene = dynamic(() => import("@/components/island/island-scene"), {
  ssr: false,
  loading: () => <p className="absolute inset-0 grid place-items-center text-ink-soft">正在前往課程島嶼…</p>,
});

const TITLES = [
  "期中專題提案", "變數與型別測驗", "讀書心得", "迴圈小測驗", "資料分析報告",
  "函式觀念測驗", "課堂筆記整理", "除錯挑戰", "網頁設計實作", "演算法測驗",
  "同儕回饋", "名詞解釋小考", "期末專題報告", "期末總複習", "學習歷程反思",
];
const STATUSES = Object.keys(STATUS_TEXT) as QuestStatus[];
const LEVELS = [1, 3, 5, 8, 12, 16];

function fakeQuests(count: number, choice: QuestStatus | "mixed", score: number): IslandQuest[] {
  return Array.from({ length: count }, (_, i) => {
    const status = choice === "mixed" ? STATUSES[(i * 3 + Math.floor(i / 4)) % STATUSES.length] : choice;
    return {
      id: `quest-${i}`,
      title: TITLES[i % TITLES.length],
      kind: i % 2 ? "quiz" : "upload",
      line: i % 4 < 2 ? "main" : "side",
      difficulty: (i % 5) + 1,
      status,
      mastery: status === "completed" ? score / 100 : status === "perfect" ? 1 : 0,
    };
  });
}

const fakeAnnouncements = (unread: number): AnnouncementItem[] => [
  { id: "a1", title: "期末專題報告：分組與時程", body: "請在 12/28 前完成分組。\n範例作品：https://example.com/projects/2025。\n有問題請到研究室討論。", pinned: true, date: "2026/12/15", edited: true, unread: false, quest: { title: "期末專題報告", href: "#" } },
  { id: "a2", title: "下週三停課一次", body: "改為線上自主學習，請完成「迴圈小測驗」。", pinned: false, date: "2026/12/23", edited: false, unread: unread > 0, quest: null },
  { id: "a3", title: "教室改到資訊大樓 305", body: "", pinned: false, date: "2026/12/22", edited: false, unread: unread > 1, quest: null },
];

const fakeFacet = (name: string, rating: number, previous: number | null = null, weakest = false) => ({ name, rating, previous, weakest });
/** 晶面圖的各種情況：重交進步、第一次繳交、重交退步、沒有設定能力的支線 */
function fakeCrystal(id: string): CrystalResult {
  if (id.startsWith("level")) return { line: "main", perfect: true, countedScore: null, facets: [fakeFacet("邏輯思考", 100), fakeFacet("創意表達", 95, null, true), fakeFacet("資料判讀", 100)] };
  if (id.startsWith("same")) return { line: "side", perfect: false, countedScore: 98, facets: [fakeFacet("邏輯思考", 70, 90), fakeFacet("創意表達", 45, 40, true), fakeFacet("溝通協作", 80, 80), fakeFacet("資料判讀", 75, 88)] };
  if (id.startsWith("plain")) return { line: "side", perfect: false, countedScore: null, facets: [fakeFacet("整體表現", 95, 60)] };
  return { line: "main", perfect: false, countedScore: null, facets: [fakeFacet("邏輯思考", 90, 55), fakeFacet("創意表達", 40, 30, true), fakeFacet("問題解決與系統規劃", 75, 75), fakeFacet("資料判讀", 100, 60), fakeFacet("溝通協作", 65)] };
}

/** 模擬評分：送出後 4 秒完成，不連資料庫也不用 AI。編號開頭決定結果 */
const startedAt = new Map<string, number>();
const fakeApi: GradingApi = {
  get: async (id) => {
    if (!startedAt.has(id)) startedAt.set(id, Date.now());
    const done = Date.now() - startedAt.get(id)! > 4000;
    const failed = id.startsWith("fail");
    return {
      status: done ? (failed ? "FAILED" : "GRADED") : "GRADING",
      ai_score: done && !failed ? 95 : null,
      mentor_comment: done && !failed ? "寫得很清楚，邊界情況也有想到！" : null,
      error_message: done && failed ? "AI 暫時忙碌" : null,
      graded_at: done ? "done" : null,
    };
  },
  diff: async (id) => ({
    xpDelta: id.startsWith("same") ? 0 : 95,
    levelBefore: 4,
    levelAfter: id.startsWith("level") ? 5 : 4,
    titleAfter: "熟練冒險者",
    statDeltas: id.startsWith("same") ? [] : [{ name: "邏輯思考", delta: 8.5, value: 28.5 }],
    newBadges: [],
    crystal: fakeCrystal(id),
  }),
  regrade: async (id) => {
    startedAt.delete(id);
    return true;
  },
  subscribe: (_, onChange) => {
    const timer = setInterval(onChange, 1000);
    return () => clearInterval(timer);
  },
};

export function IslandPrototype() {
  return (
    <GradingProvider api={fakeApi}>
      <Prototype />
    </GradingProvider>
  );
}

function Prototype() {
  const { watch, track, celebration, infusion, registerStage } = useGrading();
  const simulate = (kind: string, background = false) => {
    const item = { id: `${kind}-${crypto.randomUUID()}`, courseId: "prototype", assignmentId: "quest-0", title: TITLES[0] };
    if (background) track([item]);
    else watch(item);
  };
  const [count, setCount] = useState(12);
  const [status, setStatus] = useState<QuestStatus | "mixed">("mixed");
  const [score, setScore] = useState(80);
  const [level, setLevel] = useState(5);
  const [student, setStudent] = useState(1);
  const [night, setNight] = useState(false);
  const [unread, setUnread] = useState(2);
  const [openId, setOpenId] = useState<string | null>(null);
  const quests = useMemo(() => fakeQuests(count, status, score), [count, status, score]);
  const enter = useCallback((id: string) => setOpenId(id), []);
  const leave = useCallback(() => setOpenId(null), []);
  const readAll = useCallback(async () => setUnread(0), []);
  const guild = useMemo(() => ({ unread }), [unread]);
  const open = quests.find((q) => q.id === openId);

  return (
    <main className="fixed inset-0 overflow-hidden">
      <IslandScene
        courseId="prototype"
        quests={quests}
        email={`student${student}@example.com`}
        level={level}
        time={night ? "night" : "day"}
        celebration={celebration}
        infusion={infusion}
        onStage={registerStage}
        guild={guild}
        onQuestEnter={enter}
        onQuestLeave={leave}
      />

      <div className="card absolute top-3 left-3 z-10 px-4 py-2">
        <p className="heading text-lg">
          Lv.{level} <span className="text-sm text-accent">{levelInfo(xpForLevel(level)).title}</span>
        </p>
        <p className="hidden text-xs text-ink-soft sm:block">WASD、方向鍵或點地面移動；拖曳轉視角、滾輪縮放</p>
      </div>

      <details className="card absolute top-3 right-3 z-30 p-3 text-sm open:w-52">
        <summary className="cursor-pointer font-medium">原型設定</summary>
        <div className="mt-3 space-y-3">
          <label className="block">
            任務數量：{count}
            <input type="range" min={0} max={30} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full accent-accent" />
          </label>
          <label className="block">
            任務狀態
            <select value={status} onChange={(e) => setStatus(e.target.value as QuestStatus | "mixed")} className="input mt-1">
              <option value="mixed">混合</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_TEXT[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            已完成任務的分數：{score}
            <input type="range" min={0} max={99} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-full accent-accent" />
          </label>
          <label className="block">
            等級配件
            <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className="input mt-1">
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  Lv.{l}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-ghost w-full" onClick={() => setUnread((n) => (n ? 0 : 2))}>
            {unread ? "公告全部已讀" : "收到新公告"}
          </button>
          <button type="button" className="btn-ghost w-full" onClick={() => setStudent((n) => n + 1)}>
            換一隻角色
          </button>
          <button type="button" className="btn-ghost w-full" onClick={() => setNight((n) => !n)}>
            切換為{night ? "白天" : "夜晚"}
          </button>
          <p className="font-medium">模擬評分（4 秒後完成）</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost px-2" onClick={() => simulate("ok")}>
              完成
            </button>
            <button type="button" className="btn-ghost px-2" onClick={() => simulate("level")}>
              升級
            </button>
            <button type="button" className="btn-ghost px-2" onClick={() => simulate("same")}>
              沒進步
            </button>
            <button type="button" className="btn-ghost px-2" onClick={() => simulate("plain")}>
              無能力
            </button>
            <button type="button" className="btn-ghost px-2" onClick={() => simulate("fail")}>
              失敗
            </button>
            <button type="button" className="btn-ghost col-span-2 px-2" onClick={() => simulate("ok", true)}>
              在背景完成
            </button>
          </div>
          <input className="input" placeholder="在這裡打字，測試不打斷的提示" />
        </div>
      </details>

      {openId === GUILD.id && (
        <aside className="card absolute inset-x-3 bottom-3 z-30 p-5 sm:inset-x-auto sm:right-3 sm:w-80">
          <div className="flex items-start gap-2">
            <h2 className="heading min-w-0 flex-1 text-xl">冒險者公會</h2>
            <button type="button" className="btn-ghost px-2 py-1" aria-label="關閉" onClick={leave}>
              ✕
            </button>
          </div>
          <div className="mt-3 max-h-[60dvh] overflow-y-auto">
            <AnnouncementList items={fakeAnnouncements(unread)} onRead={readAll} />
          </div>
        </aside>
      )}
      {open && (
        <aside className="card absolute inset-x-3 bottom-3 z-30 p-5 sm:inset-x-auto sm:right-3 sm:w-80">
          <div className="flex items-start gap-2">
            <h2 className="heading min-w-0 flex-1 text-xl">{open.title}</h2>
            <button type="button" className="btn-ghost px-2 py-1" aria-label="關閉" onClick={leave}>
              ✕
            </button>
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            {open.line === "main" ? "主線" : "支線"}・{open.kind === "upload" ? "上傳作業" : "測驗"}・{STATUS_TEXT[open.status]}
          </p>
          <p className="mt-3 text-sm">這裡之後會放任務說明與繳交表單。</p>
        </aside>
      )}
    </main>
  );
}
