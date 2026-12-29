import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseContext } from "@/lib/auth";
import { getAssignments, getCodeTests, getRubric } from "@/lib/data";
import { formatCompetencies } from "@/lib/rpg";
import { PageLoading } from "@/components/page-loading";
import { AssignmentForm } from "./assignment-form";

async function Editor({ params }: { params: Promise<{ courseId: string; assignmentId: string }> }) {
  const { courseId, assignmentId } = await params;
  const ctx = await getCourseContext(courseId);
  if (!ctx?.isTeacher) notFound();
  const isNew = assignmentId === "new";
  const a = isNew ? null : (await getAssignments(courseId)).find((x) => x.id === assignmentId);
  if (!isNew && !a) notFound();
  const [rubric, codeTests] = a ? await Promise.all([getRubric(a.id), getCodeTests(a.id)]) : [null, []];

  return (
    <div className="space-y-4">
      <Link href={`/courses/${courseId}/manage`} className="text-sm text-ink-soft hover:text-accent">
        ← 任務列表
      </Link>
      <h2 className="heading text-2xl">{isNew ? "新增任務" : `編輯：${a!.title}`}</h2>
      <AssignmentForm
        courseId={courseId}
        initial={
          a
            ? {
                id: a.id,
                title: a.title,
                description: a.description,
                rubric: rubric ?? "",
                rubricVisible: a.rubric_visible,
                maxScore: Number(a.max_score),
                competencies: formatCompetencies(a.competencies),
                xpReward: a.xp_reward,
                difficulty: a.difficulty,
                questType: a.quest_type,
                isActive: a.is_active,
                discussionEnabled: a.discussion_enabled,
                codeTest: { enabled: a.code_test_enabled, mode: a.code_test_mode, weight: a.code_test_weight, cases: codeTests },
              }
            : null
        }
      />
    </div>
  );
}

export default function Page({ params }: PageProps<"/courses/[courseId]/manage/assignments/[assignmentId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Editor params={params} />
    </Suspense>
  );
}
