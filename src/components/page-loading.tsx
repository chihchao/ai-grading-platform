export function PageLoading({ label = "載入中…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-16 text-ink-soft" role="status">
      <span className="size-3 animate-ping rounded-full bg-accent" aria-hidden />
      {label}
    </div>
  );
}
