import { SidePanel } from "../../side-panel";

/** 在課程頁裡走進公會時走這裡；直接開網址則是 guild 的完整頁面。面板放在 layout，切換分頁與文章時才不會重新滑入 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SidePanel label="冒險者公會">{children}</SidePanel>;
}
