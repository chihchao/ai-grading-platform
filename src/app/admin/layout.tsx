import { Suspense } from "react";
import { TopBarShell, TopBarUser } from "@/components/top-bar";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <TopBarShell>
        <Suspense>
          <TopBarUser />
        </Suspense>
      </TopBarShell>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
