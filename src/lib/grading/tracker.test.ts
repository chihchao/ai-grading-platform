import { describe, expect, it } from "vitest";
import { EMPTY_TRACKER, trackerReducer, type SubmissionSnapshot, type TrackerAction } from "./tracker";

const sub = (id: string) => ({ id, courseId: "c", assignmentId: `task-${id}`, title: id });
const row = (status: SubmissionSnapshot["status"], graded_at: string | null = null): SubmissionSnapshot => ({
  status,
  graded_at,
  ai_score: 90,
  teacher_score: null,
  mentor_comment: null,
  error_message: null,
});
const run = (...actions: TrackerAction[]) => actions.reduce(trackerReducer, EMPTY_TRACKER);
const settle = (id: string, quiet = false, at = "t1"): TrackerAction => ({ type: "settle", id, row: row("GRADED", at), diff: null, quiet });
const track = (...ids: string[]): TrackerAction => ({ type: "track", submissions: ids.map(sub) });

describe("評分追蹤", () => {
  it("關掉等待視窗後仍繼續追蹤，完成時再跳出結果", () => {
    const closed = run({ type: "watch", submission: sub("a") }, { type: "close", id: "a" });
    expect(closed.open).toBeNull();
    expect(closed.items.a.settled).toBe(false);
    expect(trackerReducer(closed, settle("a")).open).toBe("a");
  });

  it("打字中完成時不跳出視窗，按提示才打開", () => {
    const state = run(track("a"), settle("a", true));
    expect(state.open).toBeNull();
    expect(trackerReducer(state, { type: "show", id: "a" }).open).toBe("a");
  });

  it("兩份同時完成時，看完一份才接著下一份", () => {
    const state = run(track("a", "b"), settle("a"), settle("b"));
    expect(state.open).toBe("a");
    const next = trackerReducer(state, { type: "close", id: "a" });
    expect(next.open).toBe("b");
    expect(trackerReducer(next, { type: "close", id: "b" })).toMatchObject({ open: null, items: {} });
  });

  it("看過的結果不會因頁面舊資料再次跳出", () => {
    const seen = run(track("a"), settle("a"), { type: "close", id: "a" }, track("a"), settle("a"));
    expect(seen).toMatchObject({ open: null, items: {} });
  });
});
