/**
 * Jupyter Notebook 的圖表（SPEC 3.7）：取出 PNG、JPEG 交給模型當圖片看，原位置換成標記。
 * Base64 當文字送出時模型看不懂又很耗用量，所以送出的文字裡不留任何圖片編碼。
 */
import { verifyFileContent } from "@/lib/files";

/** 每次繳交最多送出的筆記本圖片（多份 .ipynb 合計） */
export const MAX_NOTEBOOK_IMAGES = 10;

export type NotebookImage = { label: string; mimeType: string; bytes: Uint8Array };
export type Notebook = { text: string; images: NotebookImage[] };

type Cell = { cell_type?: string; source?: unknown; attachments?: Record<string, Record<string, unknown>>; outputs?: Record<string, unknown>[] };

const IMAGE_DATA_URI = /data:image\/([a-z0-9.+-]+)(?:;[a-z0-9=.-]+)*;base64,([a-z0-9+/=\s]+)/gi;
/** 其他位置的長串 Base64（舊版格式、壞掉的 JSON）；一般文字不會連續這麼長沒有空白 */
const LONG_BASE64 = /(?:[A-Za-z0-9+/]|\\n){1000,}={0,2}/g;

const joined = (v: unknown): string => (Array.isArray(v) ? v.join("") : typeof v === "string" ? v : "");

function decode(base64: string): Uint8Array | null {
  const clean = base64.replace(/\s+/g, "");
  if (!clean || clean.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
  return new Uint8Array(Buffer.from(clean, "base64"));
}

/** 檔尾也要完整，截斷的圖片送出去會讓整個請求被拒絕 */
function isComplete(bytes: Uint8Array, mimeType: string): boolean {
  const tail = Buffer.from(bytes.slice(-1024));
  return mimeType === "image/png" ? tail.includes("IEND") : tail.includes(Buffer.from([0xff, 0xd9]));
}

/** 同一次繳交的筆記本共用一個 reader，圖片編號與張數上限才會合併計算 */
export class NotebookReader {
  /** 沒有提供給模型的圖片數 */
  omitted = 0;
  private count = 0;
  /** 已提供給模型的圖片數 */
  sent = 0;

  constructor(private limit = MAX_NOTEBOOK_IMAGES) {}

  read(raw: string): Notebook {
    const images: NotebookImage[] = [];
    let nb: { cells?: Cell[] };
    try {
      nb = JSON.parse(raw);
    } catch {
      return { text: this.scrub(raw), images };
    }
    const cells = Array.isArray(nb?.cells) ? nb.cells : [];
    cells.forEach((cell, i) => {
      if (!cell || typeof cell !== "object") return;
      const at = `第 ${i + 1} 格`;
      const inline = (v: unknown, where: string) => {
        const text = joined(v);
        // 沒有內嵌圖片就保留原樣（字串或一行一項的陣列）
        return text.search(IMAGE_DATA_URI) < 0
          ? v
          : text.replace(IMAGE_DATA_URI, (_, type: string, data: string) => this.take(images, `image/${type.toLowerCase()}`, data, where));
      };
      cell.source = inline(cell.source, at);
      for (const file of Object.values(cell.attachments ?? {})) this.takeAll(images, file, `${at}的附件`);
      for (const out of Array.isArray(cell.outputs) ? cell.outputs : []) {
        const where = `${at}的輸出`;
        if (out?.text !== undefined) out.text = inline(out.text, where);
        const data = out?.data as Record<string, unknown> | undefined;
        if (!data || typeof data !== "object") continue;
        this.takeAll(images, data, where);
        for (const [mime, v] of Object.entries(data)) if (mime.startsWith("text/")) data[mime] = inline(v, where);
      }
    });
    return { text: this.scrub(JSON.stringify(nb, null, 2)), images };
  }

  /** 同一個輸出可能附上同一張圖的多種格式，只取一張 PNG 或 JPEG */
  private takeAll(images: NotebookImage[], data: Record<string, unknown>, where: string) {
    const mimes = Object.keys(data ?? {}).filter((m) => m.startsWith("image/"));
    const main = mimes.find((m) => m === "image/png") ?? mimes.find((m) => m === "image/jpeg") ?? mimes[0];
    for (const mime of mimes) data[mime] = mime === main ? this.take(images, mime, joined(data[mime]), where) : "[同一張圖的其他格式]";
  }

  private take(images: NotebookImage[], mime: string, base64: string, where: string): string {
    const name = `圖 ${++this.count}：${where}`;
    const omit = (reason: string) => {
      this.omitted++;
      return `[${name}，未提供給 AI：${reason}]`;
    };
    if (!/^image\/(png|jpe?g)$/.test(mime)) return omit("格式不支援");
    if (this.sent >= this.limit) return omit(this.limit ? `超過 ${this.limit} 張上限` : "圖片無法解讀");
    const bytes = decode(base64);
    const check = bytes && verifyFileContent("image", mime, bytes);
    if (!bytes || !check?.ok || !/png|jpeg/.test(check.mimeType) || !isComplete(bytes, check.mimeType)) return omit("圖片損壞");
    this.sent++;
    images.push({ label: `[${name}]`, mimeType: check.mimeType, bytes });
    return `[${name}]`;
  }

  private scrub(text: string): string {
    return text.replace(LONG_BASE64, "[已略過內嵌資料]");
  }
}

/** 附在評分理由後面，讓學生與教師知道有圖沒看到 */
export function omittedNote(omitted: number): string {
  return omitted > 0 ? `\n\n> 附註：筆記本中有 ${omitted} 張圖沒有納入評分（超過張數上限、格式不支援或圖片損壞），不因此扣分。` : "";
}
