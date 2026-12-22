import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { IslandPrototype } from "./island-prototype";

export const metadata: Metadata = { title: "3D 島嶼原型" };

/** 外觀原型：只用假資料，只在開發環境開放（SPEC 7.1 第二階段） */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <IslandPrototype />;
}
