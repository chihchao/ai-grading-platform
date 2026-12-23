import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

export function TopBarShell({ children }: { children?: React.ReactNode }) {
  return (
    // 浮在內容上的木板；總高 3.5rem，兩側留空的地方不擋住後面的 3D 畫面
    <header className="pointer-events-none sticky top-0 z-20 px-3 pt-2">
      <div className="plank pointer-events-auto mx-auto flex h-12 max-w-5xl items-center gap-3 px-3 sm:px-4">
        <Link href="/courses" className="heading flex min-w-0 items-center gap-2 text-base sm:text-lg">
          <span aria-hidden>🏕️</span>
          <span className="truncate">AI 評分冒險公會</span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-2 text-sm">{children}</div>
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
      <span className="hidden max-w-48 truncate sm:inline" title={user.email}>
        {user.name}
      </span>
      <form action="/auth/signout" method="post">
        <button className="btn-ghost px-3 py-1.5">登出</button>
      </form>
    </>
  );
}
