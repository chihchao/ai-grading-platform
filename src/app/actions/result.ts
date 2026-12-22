export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export function ok(): ActionResult;
export function ok<T>(data: T): ActionResult<T>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** 把資料庫錯誤轉成給使用者看的訊息（RPC 內 raise 的中文訊息直接顯示） */
export function dbError(err: { message?: string; code?: string } | null | undefined, fallback = "操作失敗，請稍後再試"): string {
  if (!err) return fallback;
  if (err.message && /[\u4e00-\u9fff]/.test(err.message)) return err.message;
  if (err.code === "42501") return "權限不足";
  return fallback;
}
