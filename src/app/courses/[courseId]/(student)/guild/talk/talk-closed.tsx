import type { CourseContext } from "@/lib/auth";
import { GuildHeader } from "../guild-header";

/** 整門課的交流關閉時，學生看到的畫面 */
export function TalkClosed({ ctx }: { ctx: CourseContext }) {
  return (
    <div className="space-y-4">
      <GuildHeader ctx={ctx} tab="talk" view="closed" />
      <p className="card p-6 text-center text-sm text-ink-soft">老師目前關閉了交流。</p>
    </div>
  );
}
