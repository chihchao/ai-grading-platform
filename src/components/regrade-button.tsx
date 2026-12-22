"use client";

import { useRouter } from "next/navigation";
import { regradeSubmission } from "@/app/actions/submissions";
import { ActionButton } from "./action-button";

export function RegradeButton({ submissionId, label = "重新評分", confirm }: { submissionId: string; label?: string; confirm?: string }) {
  const router = useRouter();
  return (
    <ActionButton
      className="btn-ghost px-3 py-1.5"
      confirm={confirm}
      action={() => regradeSubmission(submissionId)}
      onDone={() => router.refresh()}
    >
      {label}
    </ActionButton>
  );
}
