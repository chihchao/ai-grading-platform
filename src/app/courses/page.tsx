import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getCourseOverviews, listMyCourses } from "@/lib/data";
import { combineProfiles } from "@/lib/rpg";
import { CoursesHome, type HomeMenu } from "@/components/courses-home";
import { PageLoading } from "@/components/page-loading";
import { JoinCourseForm, CreateCourseForm } from "./forms";

export const metadata: Metadata = { title: "我的課程" };

const roleLabel = { owner: "建課教師", teacher: "協同教師", student: "學生" } as const;

async function CourseList() {
  const user = await requireUser();
  const courses = await listMyCourses(user.id);
  const active = courses.filter((c) => !c.archived_at);
  const archived = courses.filter((c) => c.archived_at);
  const overviews = await getCourseOverviews(active.map((c) => c.id), user.id);
  const overview = combineProfiles(overviews.map((o) => o.profile));

  const menus: HomeMenu[] = [{ id: "join", icon: "🔑", label: "加入課程", content: <JoinCourseForm /> }];
  if (user.isTeacher) menus.push({ id: "create", icon: "🏗️", label: "建立課程", content: <CreateCourseForm /> });
  if (archived.length > 0) {
    menus.push({
      id: "archived",
      icon: "📦",
      label: "已封存",
      content: (
        <div className="card p-4">
          <h2 className="heading mb-2 text-lg">已封存</h2>
          <ul className="space-y-2">
            {archived.map((c) => (
              <li key={c.id}>
                <Link href={`/courses/${c.id}/manage`} className="block rounded-xl border border-line p-3 hover:border-accent">
                  <p className="heading truncate">{c.name}</p>
                  <p className="text-sm text-ink-soft">{[c.term, "學生看不到這門課"].filter(Boolean).join(" · ")}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ),
    });
  }

  return (
    <CoursesHome
      courses={active.map((c, i) => ({ id: c.id, name: c.name, note: [c.term, roleLabel[c.role]].filter(Boolean).join(" · "), quests: overviews[i].quests }))}
      hero={{ name: user.name, email: user.email, courseCount: active.length, topCourse: active[overview.topIndex]?.name ?? null, overview }}
      menus={menus}
    />
  );
}

export default function CoursesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CourseList />
    </Suspense>
  );
}
