import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listMyCourses } from "@/lib/data";
import { PageLoading } from "@/components/page-loading";
import { JoinCourseForm, CreateCourseForm } from "./forms";

export const metadata: Metadata = { title: "我的課程" };

const roleLabel = { owner: "建課教師", teacher: "協同教師", student: "學生" } as const;

async function CourseList() {
  const user = await requireUser();
  const courses = await listMyCourses(user.id);
  const active = courses.filter((c) => !c.archived_at);
  const archived = courses.filter((c) => c.archived_at);

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        <JoinCourseForm />
        {user.isTeacher && <CreateCourseForm />}
      </div>

      <section>
        <h1 className="heading mb-3 text-2xl">我的課程</h1>
        {active.length === 0 ? (
          <div className="card p-8 text-center text-ink-soft">
            還沒有加入任何課程。請向老師索取課程代碼，輸入在上方就能加入。
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((c) => (
              <li key={c.id}>
                <Link href={`/courses/${c.id}`} className="card block p-4 transition hover:-translate-y-0.5 hover:border-accent">
                  <div className="text-2xl" aria-hidden>
                    🏝️
                  </div>
                  <p className="heading mt-1 truncate text-lg">{c.name}</p>
                  <p className="text-sm text-ink-soft">
                    {c.term || "　"} · {roleLabel[c.role]}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {archived.length > 0 && (
        <section>
          <h2 className="heading mb-3 text-lg text-ink-soft">已封存</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {archived.map((c) => (
              <li key={c.id}>
                <Link href={`/courses/${c.id}/manage`} className="card block p-4 opacity-75 hover:opacity-100">
                  <p className="heading truncate">{c.name}</p>
                  <p className="text-sm text-ink-soft">{c.term || "　"} · 學生看不到這門課</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function CoursesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CourseList />
    </Suspense>
  );
}
