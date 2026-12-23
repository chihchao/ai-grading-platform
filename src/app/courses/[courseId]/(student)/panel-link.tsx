"use client";

import { createContext, useCallback, useContext, type ComponentProps } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/** 內容是否顯示在側邊面板裡 */
export const InPanel = createContext(false);

/**
 * 側邊面板與完整頁面共用的連結。在完整頁面要整頁載入：
 * 課程頁底下的站內跳轉一律會被攔截成側邊面板，會疊在目前的頁面上。
 */
export function PanelLink({ href, ...props }: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  return useContext(InPanel) ? <Link href={href} scroll={false} {...props} /> : <a href={href} {...props} />;
}

/** 程式觸發的跳轉；取代目前這一頁，按上一頁不會回到已送出的表單 */
export function usePanelReplace() {
  const router = useRouter();
  const inPanel = useContext(InPanel);
  return useCallback(
    (href: string) => {
      if (inPanel) router.replace(href, { scroll: false });
      else location.replace(href);
    },
    [router, inPanel],
  );
}
