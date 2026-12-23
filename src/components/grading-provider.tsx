"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getResultDiff, getSubmission, regradeSubmission } from "@/app/actions/submissions";
import {
  EMPTY_TRACKER,
  isSettled,
  isWorthCelebrating,
  trackerReducer,
  type ResultDiff,
  type SubmissionSnapshot,
  type TrackedItem,
  type TrackedSubmission,
} from "@/lib/grading/tracker";
import { createClient } from "@/lib/supabase/client";
import { ResultDialog } from "./result-dialog";

export type GradingApi = {
  get: (id: string) => Promise<SubmissionSnapshot | null>;
  diff: (id: string) => Promise<ResultDiff | null>;
  regrade: (id: string) => Promise<boolean>;
  /** 狀態可能有變時呼叫 onChange；回傳取消訂閱 */
  subscribe: (id: string, onChange: () => void) => () => void;
};

const liveApi: GradingApi = {
  get: getSubmission,
  diff: async (id) => {
    const r = await getResultDiff(id);
    return r.ok ? r.data : null;
  },
  regrade: async (id) => (await regradeSubmission(id)).ok,
  subscribe(id, onChange) {
    const supabase = createClient();
    let cancelled = false;
    // 名稱每次都要不同：同名頻道還在關閉時重新訂閱，套件會交回舊頻道，之後收不到任何推播
    const channel = supabase
      .channel(`submission-${id}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "submissions", filter: `id=eq.${id}` }, onChange);
    // 要先帶上登入身分再訂閱，否則會被當成未登入者而遭拒絕
    void supabase.realtime.setAuth().then(() => {
      if (!cancelled) channel.subscribe();
    });
    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  },
};

export type CelebrationEvent = { id: string; assignmentId: string; levelUp: boolean };
const CELEBRATION_MS = 4000;
/** 作品注入水晶的動畫；播完才打開等待視窗 */
export type InfusionEvent = { id: string; assignmentId: string };
const INFUSION_MS = 2500;

type GradingContext = {
  track: (submissions: TrackedSubmission[]) => void;
  /** 剛送出繳交：開始追蹤並打開等待視窗 */
  watch: (submission: TrackedSubmission) => void;
  celebration: CelebrationEvent | null;
  infusion: InfusionEvent | null;
  /** 畫面上有 3D 島嶼時登記，繳交後才會播放注入動畫；回傳取消登記 */
  registerStage: () => () => void;
};
const Context = createContext<GradingContext | null>(null);

export function useGrading(): GradingContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useGrading 要放在 GradingProvider 裡");
  return ctx;
}

/** 放在頁面裡：把伺服器查到、還在評分的繳交交給 GradingProvider 追蹤 */
export function TrackGrading({ submissions }: { submissions: TrackedSubmission[] }) {
  const { track } = useGrading();
  useEffect(() => track(submissions), [track, submissions]);
  return null;
}

const isTyping = () => Boolean(document.activeElement?.closest("input, textarea, select"));

/** 追蹤一份繳交：Realtime 推播為主，定時查詢為備援 */
function Tracker({
  item,
  active,
  api,
  onRow,
}: {
  item: TrackedItem;
  active: boolean;
  api: GradingApi;
  onRow: (id: string, row: SubmissionSnapshot) => void;
}) {
  const router = useRouter();
  const { id } = item;

  useEffect(() => {
    let cancelled = false;
    const refreshRow = async () => {
      const row = await api.get(id).catch(() => null); // 斷線時等下一次
      if (!cancelled && row) onRow(id, row);
    };
    void refreshRow();
    const unsubscribe = api.subscribe(id, () => void refreshRow());
    const timer = setInterval(refreshRow, active ? 5000 : 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      unsubscribe();
    };
  }, [id, active, api, onRow]);

  // AI 忙碌時繳交會放回佇列，要有人載入頁面才會繼續評分；停在頁面上時就由這裡觸發
  const queued = item.row?.status === "PENDING";
  useEffect(() => {
    if (!queued) return;
    const timer = setInterval(() => router.refresh(), 30_000);
    return () => clearInterval(timer);
  }, [queued, router]);

  return null;
}

export function GradingProvider({ children, api = liveApi }: { children: ReactNode; api?: GradingApi }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(trackerReducer, EMPTY_TRACKER);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [infusion, setInfusion] = useState<InfusionEvent | null>(null);
  const stages = useRef(0);
  const settling = useRef(new Set<string>());

  const track = useCallback((submissions: TrackedSubmission[]) => dispatch({ type: "track", submissions }), []);
  const watch = useCallback((submission: TrackedSubmission) => {
    dispatch({ type: "watch", submission });
    if (stages.current > 0) setInfusion({ id: submission.id, assignmentId: submission.assignmentId });
  }, []);
  const registerStage = useCallback(() => {
    stages.current++;
    return () => {
      stages.current--;
    };
  }, []);

  const onRow = useCallback(
    async (id: string, row: SubmissionSnapshot) => {
      if (!isSettled(row)) return dispatch({ type: "progress", id, row });
      if (settling.current.has(id)) return; // 推播與定時查詢可能同時回來
      settling.current.add(id);
      const diff = row.status === "GRADED" ? await api.diff(id).catch(() => null) : null;
      settling.current.delete(id);
      dispatch({ type: "settle", id, row, diff, quiet: isTyping() });
      router.refresh(); // 建築、等級與冒險紀錄一起更新
    },
    [api, router],
  );

  // 播完、點一下或按任意鍵就結束，接著打開等待視窗
  useEffect(() => {
    if (!infusion) return;
    const end = () => setInfusion(null);
    const timer = setTimeout(end, INFUSION_MS);
    window.addEventListener("pointerdown", end);
    window.addEventListener("keydown", end);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", end);
      window.removeEventListener("keydown", end);
    };
  }, [infusion]);

  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(() => setCelebration(null), CELEBRATION_MS);
    return () => clearTimeout(timer);
  }, [celebration]);

  const items = Object.values(state.items);
  const open = state.open ? state.items[state.open] : undefined;
  const notices = open ? [] : items.filter((i) => i.settled && i.quiet);

  const close = (item: TrackedItem) => {
    dispatch({ type: "close", id: item.id });
    if (isWorthCelebrating(item.diff)) {
      const { diff } = item;
      setCelebration({ id: item.id, assignmentId: item.assignmentId, levelUp: Boolean(diff && diff.levelAfter > diff.levelBefore) });
    }
  };

  const value = useMemo(() => ({ track, watch, celebration, infusion, registerStage }), [track, watch, celebration, infusion, registerStage]);
  return (
    <Context.Provider value={value}>
      {children}
      {items
        .filter((i) => !i.settled)
        .map((i) => (
          <Tracker key={i.id} item={i} active={state.open === i.id} api={api} onRow={onRow} />
        ))}
      {infusion && (
        <p role="status" className="card pointer-events-none fixed inset-x-0 bottom-6 z-40 mx-auto w-fit px-4 py-2 text-sm shadow-2xl">
          ✨ 作品正在注入水晶…<span className="text-ink-soft">（點一下略過）</span>
        </p>
      )}
      {open && !infusion && (
        <ResultDialog
          key={open.id}
          item={open}
          onClose={() => close(open)}
          onDetails={() => {
            close(open);
            const href = `/courses/${open.courseId}/quests/${open.assignmentId}`;
            if (location.pathname !== href) router.push(href, { scroll: false });
          }}
          onRegrade={async () => {
            const accepted = await api.regrade(open.id).catch(() => false);
            if (accepted) dispatch({ type: "regrade", id: open.id });
            return accepted;
          }}
        />
      )}
      {notices.length > 0 && (
        <div role="status" className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-md flex-col gap-2">
          {notices.map((i) => (
            <div key={i.id} className="card flex items-center gap-3 px-4 py-3 text-sm shadow-2xl">
              <span className="min-w-0 flex-1 truncate">
                {i.row?.status === "GRADED" ? "✨" : "💥"} 「{i.title}」{i.row?.status === "GRADED" ? "評分完成" : "評分失敗"}
              </span>
              <button type="button" className="btn-primary px-3 py-1.5" onClick={() => dispatch({ type: "show", id: i.id })}>
                查看結果
              </button>
            </div>
          ))}
        </div>
      )}
    </Context.Provider>
  );
}
