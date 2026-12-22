import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageLoading } from "@/components/page-loading";
import { AddTeacherForm, RemoveTeacherButton } from "./teacher-forms";

export const metadata: Metadata = { title: "教師名單" };

async function Teachers() {
  const user = await requireUser();
  if (!user.isAdmin) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("teachers").select("email, is_admin, added_at").order("added_at");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="heading text-3xl">教師名單</h1>
        <p className="mt-1 text-sm text-ink-soft">名單上的人可以建立課程，也能被加為協同教師。只有平台管理員（第一位教師）能增減名單。</p>
      </div>
      <AddTeacherForm />
      <ul className="card divide-y divide-line">
        {(data ?? []).map((t) => (
          <li key={t.email} className="flex items-center gap-3 p-4 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{t.email}</span>
            {t.is_admin ? <span className="chip bg-accent-soft text-accent">平台管理員</span> : <RemoveTeacherButton email={t.email} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Teachers />
    </Suspense>
  );
}
