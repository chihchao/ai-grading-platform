"use client";

/** 放 3D 畫面的頁面共用：裝置支援、夜晚、減少動態、失敗處理 */
import { Component, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { supports3d } from "@/lib/island/view";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const q = matchMedia(query);
      q.addEventListener("change", cb);
      return () => q.removeEventListener("change", cb);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}

export const useNight = () => useMedia("(prefers-color-scheme: dark)");
export const useStill = () => useMedia("(prefers-reduced-motion: reduce)");

const never = () => () => {};
export const useSupports3d = () => useSyncExternalStore(never, supports3d, () => true);

/** 離開頁面時 Next 只是把它藏起來，但 3D 畫布已被釋放，回來要用全新的一份 */
export function useSceneKey(): number {
  const [key, setKey] = useState(0);
  useLayoutEffect(() => () => setKey((n) => n + 1), []);
  return key;
}

/** 3D 畫面載入或執行失敗時通知外層改用 2D */
export class SceneBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
