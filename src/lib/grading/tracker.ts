/**
 * 評分追蹤的狀態（純函式）：哪些繳交還在評分、哪一份的視窗開著、哪些結果還沒看。
 * 課程頁、側邊面板與完整任務頁共用一份，學生走到哪裡都收得到結果（SPEC 5.5）。
 */
import type { SubmissionRow } from "@/lib/data";
import type { CrystalResult } from "@/lib/crystal";
import type { ProfileDiff } from "@/lib/rpg";

export type TrackedSubmission = { id: string; courseId: string; assignmentId: string; title: string };
export type SubmissionSnapshot = Pick<
  SubmissionRow,
  "status" | "ai_score" | "mentor_comment" | "error_message" | "graded_at"
>;

/** 結算畫面的資料：進度變化與水晶晶面圖 */
export type ResultDiff = ProfileDiff & { crystal: CrystalResult | null };

export type TrackedItem = TrackedSubmission & {
  settled: boolean;
  row: SubmissionSnapshot | null;
  diff: ResultDiff | null;
  /** 完成時使用者正在打字：只顯示小提示，不跳出視窗 */
  quiet: boolean;
};

export type TrackerState = {
  items: Record<string, TrackedItem>;
  open: string | null;
  /** 已看過的結果；頁面上的舊資料再次要求追蹤時，不重複跳出 */
  seen: Record<string, string>;
};

export type TrackerAction =
  | { type: "track"; submissions: TrackedSubmission[] }
  | { type: "watch"; submission: TrackedSubmission }
  | { type: "progress"; id: string; row: SubmissionSnapshot }
  | { type: "settle"; id: string; row: SubmissionSnapshot; diff: ResultDiff | null; quiet: boolean }
  | { type: "show"; id: string }
  | { type: "regrade"; id: string }
  | { type: "close"; id: string };

export const EMPTY_TRACKER: TrackerState = { items: {}, open: null, seen: {} };

export const isSettled = (row: SubmissionSnapshot) => row.status === "GRADED" || row.status === "FAILED";
const resultKey = (row: SubmissionSnapshot) => `${row.status} ${row.graded_at}`;
const omit = <T>(record: Record<string, T>, id: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== id));
const waiting = (s: TrackedSubmission): TrackedItem => ({ ...s, settled: false, row: null, diff: null, quiet: false });

export function trackerReducer(state: TrackerState, action: TrackerAction): TrackerState {
  switch (action.type) {
    case "track": {
      const added = action.submissions.filter((s) => !state.items[s.id]);
      if (!added.length) return state;
      return { ...state, items: { ...state.items, ...Object.fromEntries(added.map((s) => [s.id, waiting(s)])) } };
    }
    case "watch": {
      const { submission } = action;
      return { ...state, items: { ...state.items, [submission.id]: waiting(submission) }, open: submission.id };
    }
    case "progress": {
      const item = state.items[action.id];
      if (!item || item.settled) return state;
      return {
        ...state,
        items: { ...state.items, [action.id]: { ...item, row: action.row } },
        seen: omit(state.seen, action.id), // 又在評分了，之後的結果是新的
      };
    }
    case "settle": {
      const item = state.items[action.id];
      if (!item || item.settled) return state;
      if (state.seen[action.id] === resultKey(action.row) && state.open !== action.id) {
        return { ...state, items: omit(state.items, action.id) };
      }
      const { row, diff, quiet } = action;
      return {
        ...state,
        items: { ...state.items, [action.id]: { ...item, settled: true, row, diff, quiet } },
        open: state.open ?? (quiet ? null : action.id),
      };
    }
    case "show":
      return state.items[action.id] ? { ...state, open: action.id } : state;
    case "regrade": {
      const item = state.items[action.id];
      if (!item) return state;
      return { ...state, items: { ...state.items, [action.id]: waiting(item) }, seen: omit(state.seen, action.id) };
    }
    case "close": {
      const item = state.items[action.id];
      const done = item?.settled && item.row;
      const items = done ? omit(state.items, action.id) : state.items;
      const next = Object.values(items).find((i) => i.settled && !i.quiet);
      return {
        items,
        open: next?.id ?? null,
        seen: done ? { ...state.seen, [action.id]: resultKey(done) } : state.seen,
      };
    }
  }
}

/** 有進步才慶祝；重交但沒有超過最高分時只顯示結果 */
export function isWorthCelebrating(diff: ProfileDiff | null): boolean {
  return Boolean(diff && (diff.xpDelta > 0 || diff.newBadges.length > 0));
}
