/**
 * 繳交檔案的白名單與檢查（SPEC 3.2）。前端選檔與伺服器端共用這一份設定。
 * 這個檔案不能 import 任何只限伺服器的模組。
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 單檔 10MB（以壓縮後大小計）
export const MAX_FILES = 5; // 每次繳交最多 5 個檔案
export const MAX_TEXT_CHARS = 50_000; // 文字作答框上限
export const IMAGE_MAX_EDGE = 2000; // 圖片長邊上限（px），上傳前在瀏覽器壓縮

export type FileKind = "pdf" | "text" | "image";

/** 純文字類：以 UTF-8 文字送給模型 */
const TEXT_EXTENSIONS = [
  "txt", "md", "csv", "tsv", "ipynb", "py", "json", "js", "jsx", "ts", "tsx", "html", "htm",
  "css", "scss", "xml", "yaml", "yml", "sql", "java", "c", "cpp", "h", "hpp", "cs",
  "go", "rs", "php", "rb", "r", "sh", "bat", "ps1", "log", "ini", "toml", "tex", "kt", "swift", "m",
] as const;

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

const AUDIO = ["mp3", "wav", "aac", "flac", "ogg", "oga", "m4a", "aiff", "aif", "wma", "opus"];
const VIDEO = ["mp4", "mov", "webm", "mpeg", "mpg", "avi", "mkv", "wmv", "flv", "3gp", "m4v"];
const OFFICE = ["doc", "docx", "ppt", "pptx", "xls", "xlsx", "odt", "odp", "ods", "rtf", "pages", "key", "numbers"];

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export type FileCheck =
  | { ok: true; kind: FileKind; mimeType: string }
  | { ok: false; reason: string };

/** 依副檔名判斷是否允許（前端先擋；伺服器還會再驗實際內容） */
export function classifyFileName(name: string): FileCheck {
  const ext = extensionOf(name);
  if (ext === "pdf") return { ok: true, kind: "pdf", mimeType: "application/pdf" };
  if (ext in IMAGE_MIME) return { ok: true, kind: "image", mimeType: IMAGE_MIME[ext] };
  if ((TEXT_EXTENSIONS as readonly string[]).includes(ext)) {
    return { ok: true, kind: "text", mimeType: ext === "ipynb" || ext === "json" ? "application/json" : "text/plain" };
  }
  if (OFFICE.includes(ext)) {
    return { ok: false, reason: `「${name}」是 Office 檔，平台不接受。請先另存成 PDF 再上傳。` };
  }
  if (AUDIO.includes(ext)) return { ok: false, reason: `「${name}」是音訊檔，平台不接受音訊。` };
  if (VIDEO.includes(ext)) return { ok: false, reason: `「${name}」是影片檔，平台不接受影片。` };
  if (ext === "gif") return { ok: false, reason: `「${name}」是 GIF，請改存成 PNG 或 JPEG。` };
  return {
    ok: false,
    reason: `「${name}」的檔案類型不在允許清單內。可上傳 PDF、圖片（PNG、JPEG、WebP）與純文字或程式碼檔。`,
  };
}

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  return sig.every((b, i) => bytes[offset + i] === b);
}

function ascii(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.slice(from, to));
}

/**
 * 以實際內容（檔頭）確認檔案真的是宣稱的類型，不只看副檔名（SPEC 3.2）。
 * `head` 為檔案開頭至少 64KB（檔案較小就整個檔案）。
 */
export function verifyFileContent(kind: FileKind, mimeType: string, head: Uint8Array): FileCheck {
  const bad = (reason: string): FileCheck => ({ ok: false, reason });
  if (head.length === 0) return bad("檔案是空的");

  if (kind === "pdf") {
    return startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-
      ? { ok: true, kind, mimeType }
      : bad("檔案內容不是 PDF");
  }

  if (kind === "image") {
    const isPng = startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const isJpeg = startsWith(head, [0xff, 0xd8, 0xff]);
    const isWebp = ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP";
    const isHeif = ascii(head, 4, 8) === "ftyp" && /^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(ascii(head, 8, 12));
    if (isPng) return { ok: true, kind, mimeType: "image/png" };
    if (isJpeg) return { ok: true, kind, mimeType: "image/jpeg" };
    if (isWebp) return { ok: true, kind, mimeType: "image/webp" };
    if (isHeif) return { ok: true, kind, mimeType: mimeType === "image/heif" ? "image/heif" : "image/heic" };
    return bad("檔案內容不是支援的圖片格式");
  }

  // 純文字：不能有 NUL 位元組，且要是合法 UTF-8（壓縮檔、Office 檔改副檔名會在這裡被擋下）
  if (head.includes(0)) return bad("檔案內容不是純文字");
  try {
    // stream 模式：檔頭可能剛好切在多位元組字元中間，結尾不完整的字元不算錯
    new TextDecoder("utf-8", { fatal: true }).decode(head, { stream: true });
  } catch {
    return bad("檔案不是 UTF-8 編碼的純文字，請另存成 UTF-8 再上傳");
  }
  return { ok: true, kind, mimeType };
}

/** Jupyter Notebook：移除內嵌圖片 Base64 輸出，保留程式碼與文字（沿用原專案） */
export function sanitizeIpynb(raw: string): string {
  try {
    const nb = JSON.parse(raw) as { cells?: { outputs?: { data?: Record<string, unknown> }[] }[] };
    for (const cell of nb.cells ?? []) {
      for (const out of cell.outputs ?? []) {
        if (!out.data) continue;
        for (const mime of Object.keys(out.data)) {
          if (mime.startsWith("image/")) out.data[mime] = "[已略過內嵌圖片]";
        }
      }
    }
    return JSON.stringify(nb, null, 2);
  } catch {
    return raw;
  }
}

/** 儲存用的安全檔名：Supabase Storage 的路徑不接受中文，只留英數字；原始檔名另存在資料庫 */
export function safeStorageName(name: string, index: number): string {
  const ext = extensionOf(name);
  const base = name
    .slice(0, ext ? -(ext.length + 1) : undefined)
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `${index + 1}-${base || "file"}${ext ? "." + ext : ""}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
