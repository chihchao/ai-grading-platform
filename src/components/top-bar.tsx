import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

export function TopBarShell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
        <Link href="/courses" className="heading flex items-center gap-2 text-lg text-ink">
          <span aria-hidden>🏕️</span>
          <span>AI 評分冒險公會</span>
        </Link>
        <div className="ml-auto flex items-center gap-2 text-sm">{children}</div>
      </div>
    </header>
  );
}

export async function TopBarUser() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <>
      {user.isAdmin && (
        <Link href="/admin/teachers" className="btn-ghost px-3 py-1.5">
          平台管理
        </Link>
      )}
      <span className="hidden max-w-48 truncate text-ink-soft sm:inline" title={user.email}>
        {user.name}
      </span>
      <form action="/auth/signout" method="post">
        <button className="btn-ghost px-3 py-1.5">登出</button>
      </form>
    </>
  );
}
