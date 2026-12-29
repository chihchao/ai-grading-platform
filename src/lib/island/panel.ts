import { useSyncExternalStore } from "react";

/** 側邊面板在寬螢幕上的寬度（px）；要和 globals.css 的 --panel-width 一致 */
export const panelWidth = (viewport: number) => Math.min(704, Math.max(480, viewport * 0.45));

const KEY = "panel_wide";
const listeners = new Set<() => void>();
let wide: boolean | null = null;

function read(): boolean {
  if (wide === null) {
    try {
      wide = localStorage.getItem(KEY) === "1";
    } catch {
      wide = false; // 瀏覽器不開放儲存時，只在這次瀏覽有效
    }
  }
  return wide;
}

export function setPanelWide(next: boolean) {
  wide = next;
  try {
    localStorage.setItem(KEY, next ? "1" : "0");
  } catch {}
  listeners.forEach((l) => l());
}

/** 是否使用「放大閱讀」；記住使用者上次的選擇 */
export const usePanelWide = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => false,
  );
