import { Suspense } from "react";
import { TopBarShell, TopBarUser } from "@/components/top-bar";

export default function CoursesLayout({ children }: LayoutProps<"/courses">) {
  return (
    <>
      <TopBarShell>
        <Suspense>
          <TopBarUser />
        </Suspense>
      </TopBarShell>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
