const map = {
  UPLOADING: { text: "上傳中", cls: "bg-surface-2 text-ink-soft" },
  PENDING: { text: "排隊中", cls: "bg-info-soft text-info" },
  GRADING: { text: "評分中", cls: "bg-info-soft text-info" },
  GRADED: { text: "已評分", cls: "bg-good-soft text-good" },
  FAILED: { text: "評分失敗", cls: "bg-bad-soft text-bad" },
} as const;

export function StatusChip({ status }: { status: keyof typeof map }) {
  const s = map[status];
  return (
    <span className={`chip ${s.cls}`}>
      {(status === "PENDING" || status === "GRADING") && (
        <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden />
      )}
      {s.text}
    </span>
  );
}
