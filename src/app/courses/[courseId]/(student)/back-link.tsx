import Link from "next/link";

export async function BackLink({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return (
    <Link href={`/courses/${courseId}`} className="inline-block text-sm text-ink-soft hover:text-accent">
      ← 回到課程
    </Link>
  );
}
