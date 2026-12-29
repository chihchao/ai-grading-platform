"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { finalizeSubmission, prepareSubmission } from "@/app/actions/submissions";
import { classifyFileName, formatBytes, MAX_FILE_BYTES, MAX_FILES, MAX_TEXT_CHARS } from "@/lib/files";
import { compressImage } from "@/lib/image-compress";
import { STORAGE_BUCKET_PUBLIC } from "@/lib/storage-bucket";
import { MarkdownInput } from "@/components/markdown-input";
import { useGrading } from "@/components/grading-provider";

type Picked = { file: File; note?: string };

const ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,.heic,.heif,.txt,.md,.csv,.tsv,.ipynb,.py,.json,.js,.jsx,.ts,.tsx,.html,.htm,.css,.scss,.xml,.yaml,.yml,.sql,.java,.c,.cpp,.h,.hpp,.cs,.go,.rs,.php,.rb,.r,.sh,.bat,.ps1,.log,.ini,.toml,.tex,.kt,.swift,.m";

export function SubmitForm({
  courseId,
  assignmentId,
  title,
  attemptCount,
  disabled,
}: {
  courseId: string;
  assignmentId: string;
  title: string;
  attemptCount: number;
  disabled: boolean;
}) {
  const router = useRouter();
  const answerId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Picked[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [phase, setPhase] = useState<"idle" | "preparing" | "uploading" | "checking">("idle");
  const [progress, setProgress] = useState(0);
  const { watch } = useGrading();

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const errs: string[] = [];
    const next = [...files];
    for (const raw of Array.from(list)) {
      if (next.length >= MAX_FILES) {
        errs.push(`每次最多上傳 ${MAX_FILES} 個檔案`);
        break;
      }
      const check = classifyFileName(raw.name);
      if (!check.ok) {
        errs.push(check.reason);
        continue;
      }
      let file = raw;
      let note: string | undefined;
      if (check.kind === "image") {
        file = await compressImage(raw);
        if (file !== raw) note = `已壓縮：${formatBytes(raw.size)} → ${formatBytes(file.size)}`;
      }
      if (file.size > MAX_FILE_BYTES) {
        errs.push(`「${raw.name}」${check.kind === "image" ? "壓縮後仍" : ""}超過 10MB 上限`);
        continue;
      }
      next.push({ file, note });
    }
    setFiles(next);
    setErrors(errs);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function submit() {
    setErrors([]);
    setPhase("preparing");
    const prep = await prepareSubmission({
      courseId,
      assignmentId,
      text,
      files: files.map((f) => ({ name: f.file.name, size: f.file.size })),
    });
    if (!prep.ok) {
      setErrors([prep.error]);
      setPhase("idle");
      return;
    }

    if (prep.data.uploads.length) {
      setPhase("uploading");
      const supabase = createClient();
      for (const [i, u] of prep.data.uploads.entries()) {
        const { error } = await supabase.storage
          .from(STORAGE_BUCKET_PUBLIC)
          .uploadToSignedUrl(u.path, u.token, files[i].file, { contentType: files[i].file.type || undefined });
        if (error) {
          setErrors([`「${u.name}」上傳失敗，請檢查網路後再試一次`]);
          setPhase("idle");
          return;
        }
        setProgress(Math.round(((i + 1) / prep.data.uploads.length) * 100));
      }
      setPhase("checking");
      const fin = await finalizeSubmission(prep.data.submissionId);
      if (!fin.ok) {
        setErrors([fin.error]);
        setPhase("idle");
        return;
      }
    }

    setText("");
    setFiles([]);
    setPhase("idle");
    setProgress(0);
    watch({ id: prep.data.submissionId, courseId, assignmentId, title });
    router.refresh();
  }

  const busy = phase !== "idle";
  const empty = !text.trim() && files.length === 0;

  return (
    <section className="card p-6">
      <h2 className="heading text-xl">{attemptCount ? `再次挑戰（第 ${attemptCount + 1} 次）` : "接下任務"}</h2>
      <p className="mt-1 text-sm text-ink-soft">可以重複繳交，成績採計最高分的那一次。</p>

      <div className="mt-4">
        <MarkdownInput
          id={answerId}
          label="文字作答（選填）"
          className="min-h-36 font-mono text-[13px] leading-relaxed"
          value={text}
          onChange={(v) => setText(v.slice(0, MAX_TEXT_CHARS))}
          placeholder="在這裡寫下你的作答，或貼上程式碼…"
          disabled={busy}
        />
      </div>
      <p className="mt-1 text-right text-xs text-ink-soft">
        {text.length.toLocaleString()} / {MAX_TEXT_CHARS.toLocaleString()}
      </p>

      <div
        className="mt-3 rounded-xl border-2 border-dashed border-line p-4 text-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy) void addFiles(e.dataTransfer.files);
        }}
      >
        <p className="text-sm text-ink-soft">把檔案拖到這裡，或</p>
        <button type="button" className="btn-ghost mt-2" onClick={() => inputRef.current?.click()} disabled={busy || files.length >= MAX_FILES}>
          選擇檔案
        </button>
        <input ref={inputRef} type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => void addFiles(e.target.files)} />
        <p className="mt-2 text-xs text-ink-soft">
          PDF、圖片（PNG、JPEG、WebP）、純文字與程式碼檔（含 .ipynb）。單檔 10MB，最多 {MAX_FILES} 個。Office 檔請先另存成 PDF。
        </p>
        <p className="mt-1 text-xs text-ink-soft">評分結束後，平台會刪除上傳的檔案，請自行保留原檔。</p>
      </div>

      {files.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{f.file.name}</span>
              <span className="text-xs text-ink-soft">{f.note ?? formatBytes(f.file.size)}</span>
              <button
                type="button"
                className="text-ink-soft hover:text-bad"
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
                disabled={busy}
                aria-label={`移除 ${f.file.name}`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {errors.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 rounded-xl bg-bad-soft p-3 text-sm text-bad">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button type="button" className="btn-primary px-6" onClick={submit} disabled={busy || empty || disabled}>
          {phase === "preparing" && "準備中…"}
          {phase === "uploading" && `上傳中 ${progress}%`}
          {phase === "checking" && "檢查檔案…"}
          {phase === "idle" && "送出繳交"}
        </button>
        {disabled && <span className="text-sm text-ink-soft">上一份繳交還在評分中，完成後才能再交。</span>}
      </div>
    </section>
  );
}
