/** 記住使用者選的 2D / 3D；伺服器讀 cookie，第一次畫面就是對的 */
export const VIEW_COOKIE = "course_view";
export type CourseViewMode = "2d" | "3d";

export function rememberView(view: CourseViewMode) {
  document.cookie = `${VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
}

let supported: boolean | null = null;

/** three.js 需要 WebGL 2；只檢查一次 */
export function supports3d(): boolean {
  if (supported === null) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      supported = Boolean(gl);
      gl?.getExtension("WEBGL_lose_context")?.loseContext(); // 瀏覽器同時能開的數量有限，用完就還
    } catch {
      supported = false;
    }
  }
  return supported;
}
