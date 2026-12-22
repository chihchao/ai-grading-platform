import { GradingProvider } from "@/components/grading-provider";

/** 學生畫面：panel 是從側邊滑出的任務，課程頁留在後面；評分結果在每一頁都收得到（SPEC 5.5） */
export default function StudentLayout({ children, panel }: { children: React.ReactNode; panel: React.ReactNode }) {
  return (
    <GradingProvider>
      {children}
      {panel}
    </GradingProvider>
  );
}
