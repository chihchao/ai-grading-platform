import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAnnouncements, getAssignments, getLeaderboard, getMyProfile, getMySubmissions, gradingSubmissions } from "@/lib/data";
import { recoverAndKick } from "@/lib/grading/queue";
import { toIslandQuests } from "@/lib/island/quests";
import { VIEW_COOKIE } from "@/lib/island/view";
import { Achievements, ProfileCard, XpBar } from "@/components/profile-card";
import { TrackGrading } from "@/components/grading-provider";
import { Leaderboard } from "@/components/leaderboard";
import { PageLoading } from "@/components/page-loading";
import { CourseView } from "./course-view";
import { NicknameEditor } from "./nickname-editor";
import { QuestList } from "./quest-list";

async function CourseHome({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx) notFound();
  await recoverAndKick();

  const [assignments, profile, mySubs, leaderboard, announcements, cookieStore] = await Promise.all([
    getAssignments(courseId),
    getMyProfile(courseId, ctx.user.id),
    getMySubmissions(courseId, ctx.user.id),
    ctx.course.leaderboard_enabled ? getLeaderboard(courseId, ctx.user.id) : Promise.resolve(null),
    getAnnouncements(courseId, ctx.user.id),
    cookies(),
  ]);

  const questList = <QuestList courseId={courseId} assignments={assignments} submissions={mySubs} profile={profile} />;
  const nicknameEditor = <NicknameEditor courseId={courseId} nickname={ctx.nickname} />;
  const ranking = leaderboard && <Leaderboard rows={leaderboard} />;
  const unread = announcements.unread.length;
  const manageLink = ctx.isTeacher && (
    <Link href={`/courses/${courseId}/manage`} className="btn-primary px-3 py-1.5">
      教師後台
    </Link>
  );

  return (
    <>
      <TrackGrading submissions={gradingSubmissions(mySubs, assignments)} />
      <CourseView
        key={courseId}
        courseId={courseId}
        initialView={cookieStore.get(VIEW_COOKIE)?.value === "2d" ? "2d" : "3d"}
        quests={toIslandQuests(assignments, profile.quests, mySubs)}
        email={ctx.user.email}
        level={profile.level}
        unread={unread}
        manageLink={manageLink}
        status={
          <>
            <h1 className="truncate text-xs text-ink-soft">{ctx.course.name}</h1>
            <p className="heading truncate text-lg leading-snug">
              Lv.{profile.level} <span className="text-sm text-accent">{profile.title}</span>
            </p>
            <p className="mb-1 truncate text-sm">{ctx.nickname}</p>
            <XpBar profile={profile} />
          </>
        }
        menus={[
          { id: "quests", icon: "📜", label: "任務", content: questList },
          {
            id: "profile",
            icon: "🏅",
            label: "能力與徽章",
            content: (
              <div className="space-y-4">
                <section className="card px-5 pb-5">
                  <Achievements profile={profile} />
                </section>
                {nicknameEditor}
              </div>
            ),
          },
          ...(ranking ? [{ id: "ranking", icon: "🏆", label: "排行榜", content: ranking }] : []),
        ]}
        header={
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink-soft">{ctx.course.term}</p>
            <h1 className="heading truncate text-3xl">{ctx.course.name}</h1>
          </div>
        }
      >
        <Link href={`/courses/${courseId}/guild`} scroll={false} className="card flex items-center gap-3 p-4 transition hover:border-accent">
          <span aria-hidden className="text-2xl">🏰</span>
          <span className="min-w-0 flex-1">
            <span className="heading block text-lg">冒險者公會</span>
            <span className="block truncate text-sm text-ink-soft">{announcements.items[0]?.title ?? "佈告欄上還沒有公告"}</span>
          </span>
          {unread > 0 && <span className="chip shrink-0 bg-bad-soft text-bad">{unread} 則新公告</span>}
        </Link>
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          {questList}
          <aside className="space-y-6">
            <ProfileCard profile={profile} nickname={ctx.nickname} />
            {nicknameEditor}
            {ranking}
          </aside>
        </div>
      </CourseView>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ courseId: string }> }) {
  return (
    <Suspense fallback={<PageLoading label="正在前往課程島嶼…" />}>
      <CourseHome params={params} />
    </Suspense>
  );
}
