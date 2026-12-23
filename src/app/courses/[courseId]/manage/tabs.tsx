"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

export function ManageTabs() {
  const { courseId } = useParams<{ courseId: string }>();
  const pathname = usePathname();
  const base = `/courses/${courseId}/manage`;
  const tabs = [
    { href: base, label: "任務" },
    { href: `${base}/announcements`, label: "公告" },
    { href: `${base}/submissions`, label: "繳交與成績" },
    { href: `${base}/members`, label: "成員" },
    { href: `${base}/settings`, label: "課程設定" },
  ];
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="後台分頁">
      {tabs.map((t) => {
        const active = t.href === base ? pathname === base || pathname.startsWith(`${base}/assignments`) : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 border-b-2 px-4 py-2 text-sm font-medium ${
              active ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
