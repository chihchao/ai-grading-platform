/**
 * 執行程式輔助評分（SPEC 3.6）的純函式：產生測試程式、核對執行紀錄、比對答案、計算分數。
 * 測試程式由 Gemini 的執行環境原樣執行；是否採信與對錯都在這裡判斷，不看模型的轉述。
 */
import { z } from "zod";

export const MAX_CODE_TESTS = 10;
/** 模型要逐字照抄測試程式，太長容易抄錯或逾時 */
export const MAX_SOURCE_CHARS = 12_000;
export const DEFAULT_CODE_TEST_WEIGHT = 70;
const MAX_EXPECTED_CHARS = 1000;

export type CodeTestMode = "function" | "stdin";
export type CodeTestCase = { input: string; expected: string };
export type CodeTestOutcome = { status: "ok" | "error" | "timeout"; actual: string };
export type CodeTestResult = CodeTestCase & CodeTestOutcome & { passed: boolean };

const caseSchema = z.object({
  input: z.string().max(2000, "測試輸入最多 2000 字"),
  expected: z.string().max(MAX_EXPECTED_CHARS, `預期結果最多 ${MAX_EXPECTED_CHARS} 字`),
});

/** 任務表單的測試設定；關閉時案例可以留空，內容照樣保存，之後再開啟不必重填 */
export const codeTestSchema = z
  .object({
    enabled: z.boolean(),
    mode: z.enum(["function", "stdin"]),
    weight: z.coerce.number().int().min(0, "正確性比重要在 0 到 100 之間").max(100, "正確性比重要在 0 到 100 之間"),
    cases: z.array(caseSchema).max(MAX_CODE_TESTS, `測試案例最多 ${MAX_CODE_TESTS} 個`),
  })
  .superRefine((v, ctx) => {
    if (!v.enabled) return;
    if (!v.cases.length) ctx.addIssue({ code: "custom", message: "開啟「執行程式輔助評分」時，至少要有一個測試案例" });
    v.cases.forEach((c, i) => {
      if (v.mode !== "function") return;
      if (!c.input.trim() || !c.expected.trim()) ctx.addIssue({ code: "custom", message: `測試案例 ${i + 1} 的呼叫式與預期回傳值都要填寫` });
      else if (/[\r\n]/.test(c.input.trim())) ctx.addIssue({ code: "custom", message: `測試案例 ${i + 1} 的呼叫式只能有一行` });
    });
  });

export type CodeTestSettings = z.output<typeof codeTestSchema>;

const newlines = (s: string) => s.replace(/\r\n?/g, "\n");
const pyList = (items: string[]) => (items.length ? `[\n${items.map((s) => `    ${JSON.stringify(s)},`).join("\n")}\n]` : "[]");

// 子行程：在同一個直譯器裡依序求值，每完成一個案例就從 fd 回報一行。
// 學生自己印的內容丟棄；SIGALRM 擋得住一般的無窮迴圈，擋不住的由上層直接結束行程。
const FUNCTION_CHILD = `import json, os, signal, sys
cfg = json.loads(sys.stdin.read())
sys.stdin = open(os.devnull)
class Stop(BaseException):
    pass
def on_alarm(*_):
    raise Stop()
signal.signal(signal.SIGALRM, on_alarm)
def report(status, actual):
    os.write(cfg["fd"], (json.dumps([status, actual[:cfg["cap"]]]) + "\\n").encode())
def guarded(fn, limit=cfg["limit"]):
    signal.setitimer(signal.ITIMER_REAL, limit)
    try:
        return "ok", fn()
    except Stop:
        return "timeout", ""
    except BaseException as e:
        return "error", type(e).__name__ + ": " + str(e)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
ns = {"__name__": "student"}
def load():
    exec(compile(cfg["src"], "main.py", "exec"), ns)
    return ""
loaded, why = guarded(load, cfg["load"])
report(loaded, why)
for call in cfg["calls"]:
    report(*guarded(lambda: repr(eval(call, ns))))
`;

/**
 * 組成測試程式。只輸出實際結果，不含預期答案；nonce 用來和其他輸出區分。
 * 函式題每個案例限時 2 秒，載入程式（含 import 套件）限時 5 秒；標準輸入題每次都要重新載入，
 * 依剩餘時間平均分配，每個案例 2 到 5 秒。全部最多約 27 秒，在執行環境的 30 秒上限內。
 */
export function buildHarness(source: string, mode: CodeTestMode, inputs: string[], nonce: string): string {
  const head = `import json, os, select, subprocess, sys, tempfile, time
SRC = "\\n".join(${pyList(newlines(source).split("\n"))})
CASES = ${pyList(inputs.map(newlines))}
LIMIT = 2.0
LOAD = 5.0
CAP = 1200
DEADLINE = time.time() + 25
PY = [sys.executable or "python3", "-I", "-X", "utf8"]
out = []
`;
  const body =
    mode === "stdin"
      ? `path = os.path.join(tempfile.mkdtemp(), "main.py")
with open(path, "w", encoding="utf-8") as f:
    f.write(SRC)
for text in CASES:
    if time.time() > DEADLINE:
        out.append(["timeout", ""])
        continue
    limit = max(LIMIT, min(LOAD, (DEADLINE - time.time()) / (len(CASES) - len(out))))
    try:
        r = subprocess.run(PY + [path], input=text + "\\n", capture_output=True, encoding="utf-8", errors="replace", timeout=limit)
        if r.returncode == 0:
            out.append(["ok", r.stdout[:CAP]])
        else:
            out.append(["error", (r.stderr.strip().splitlines() or ["exit " + str(r.returncode)])[-1][:CAP]])
    except subprocess.TimeoutExpired:
        out.append(["timeout", ""])
`
      : `CHILD = "\\n".join(${pyList(FUNCTION_CHILD.trimEnd().split("\n"))})
def read_line(fd, wait):
    buf = b""
    end = min(time.time() + wait, DEADLINE)
    while not buf.endswith(b"\\n"):
        if not select.select([fd], [], [], max(0, end - time.time()))[0]:
            return None
        chunk = os.read(fd, 1)
        if not chunk:
            return ["error", "process exited"]
        buf += chunk
    return json.loads(buf)
while len(out) < len(CASES):
    if time.time() > DEADLINE:
        out.append(["timeout", ""])
        continue
    rfd, wfd = os.pipe()
    p = subprocess.Popen(PY + ["-c", CHILD], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, pass_fds=[wfd])
    os.close(wfd)
    p.stdin.write(json.dumps({"src": SRC, "calls": CASES[len(out):], "limit": LIMIT, "load": LOAD, "cap": CAP, "fd": wfd}).encode())
    p.stdin.close()
    loaded = read_line(rfd, LOAD + 1) or ["timeout", ""]
    if loaded[0] == "timeout" or loaded[1].startswith(("SyntaxError", "IndentationError", "TabError", "process exited")):
        out += [loaded] * (len(CASES) - len(out))
    while len(out) < len(CASES):
        got = read_line(rfd, LIMIT + 0.4) or ["timeout", "killed"]
        if got[0] == "error" and got[1].startswith("NameError") and loaded[0] == "error":
            got = loaded
        out.append(got)
        if got[1] in ("killed", "process exited"):
            break
    p.kill()
    p.wait()
    os.close(rfd)
`;
  return `${head}${body}print(${JSON.stringify(nonce)} + json.dumps(out))\n`;
}

/** 只忽略行尾空白與結尾換行 */
const normalizeCode = (s: string) => newlines(s).split("\n").map((l) => l.trimEnd()).join("\n").trimEnd();

/** API 回傳的一次執行：實際執行的程式碼與它的輸出 */
export type Execution = { code: string; ok: boolean; output: string };

const outcomeSchema = z.array(z.tuple([z.enum(["ok", "error", "timeout"]), z.string()]));

/** 從執行紀錄找出與測試程式完全一致的第一次執行，讀出每個案例的實際結果 */
export function readExecutions(
  executions: Execution[],
  harness: string,
  nonce: string,
  caseCount: number,
): { ok: true; outcomes: CodeTestOutcome[] } | { ok: false; reason: string } {
  if (!executions.length) return { ok: false, reason: "AI 沒有執行程式" };
  const want = normalizeCode(harness);
  const run = executions.find((e) => normalizeCode(e.code) === want);
  if (!run) return { ok: false, reason: "執行的程式與平台產生的不一致" };
  const line = run.ok ? run.output.split("\n").find((l) => l.startsWith(nonce)) : undefined;
  if (!line) return { ok: false, reason: "執行輸出不完整" };
  try {
    const rows = outcomeSchema.length(caseCount).parse(JSON.parse(line.slice(nonce.length)));
    // 資料庫存不了 NUL 與不成對的代理字元
    const clean = (s: string) => s.replaceAll("\0", "\ufffd").toWellFormed();
    return { ok: true, outcomes: rows.map(([status, actual]) => ({ status, actual: status === "timeout" ? "" : clean(actual) })) };
  } catch {
    return { ok: false, reason: "執行輸出不完整" };
  }
}

// ---------- 比對答案 ----------

type Literal =
  | { t: "num"; raw: string }
  | { t: "str"; v: string }
  | { t: "name"; v: string }
  | { t: "list" | "tuple" | "set"; items: Literal[] }
  | { t: "dict"; items: [Literal, Literal][] };

/** 解析 Python 字面值（數字、字串、True/None、list、tuple、set、dict）；看不懂就回傳 null */
function parseLiteral(text: string): Literal | null {
  let i = 0;
  const skip = () => {
    while (/\s/.test(text[i] ?? "")) i++;
  };
  const bad = (): never => {
    throw new SyntaxError("literal");
  };
  const eat = (ch: string) => {
    skip();
    if (text[i] !== ch) return false;
    i++;
    return true;
  };
  function str(): Literal {
    const quote = text[i++];
    let v = "";
    for (;;) {
      const ch = text[i++];
      if (ch === undefined || ch === "\n") bad();
      if (ch === quote) return { t: "str", v };
      if (ch !== "\\") {
        v += ch;
        continue;
      }
      const e = text[i++];
      const simple: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", "'": "'", '"': '"', "0": "\0" };
      const width = { x: 2, u: 4, U: 8 }[e];
      if (width) {
        const hex = text.slice(i, i + width);
        if (!/^[0-9a-f]+$/i.test(hex) || hex.length !== width || parseInt(hex, 16) > 0x10ffff) bad();
        v += String.fromCodePoint(parseInt(hex, 16));
        i += width;
      } else v += simple[e] ?? bad();
    }
  }
  function seq(close: string): { items: Literal[]; comma: boolean } {
    const items: Literal[] = [];
    let comma = false;
    while (!eat(close)) {
      if (items.length && !comma) bad();
      items.push(value());
      comma = eat(",");
    }
    return { items, comma };
  }
  function value(): Literal {
    skip();
    const ch = text[i];
    if (ch === "'" || ch === '"') return str();
    if (eat("[")) return { t: "list", items: seq("]").items };
    if (eat("(")) {
      const { items, comma } = seq(")");
      return items.length === 1 && !comma ? items[0] : { t: "tuple", items };
    }
    if (eat("{")) {
      if (eat("}")) return { t: "dict", items: [] };
      const first = value();
      if (!eat(":")) {
        if (eat("}")) return { t: "set", items: [first] };
        return eat(",") ? { t: "set", items: [first, ...seq("}").items] } : bad();
      }
      const items: [Literal, Literal][] = [[first, value()]];
      while (!eat("}")) {
        if (!eat(",")) bad();
        if (eat("}")) break;
        const k = value();
        if (!eat(":")) bad();
        items.push([k, value()]);
      }
      return { t: "dict", items };
    }
    const token = /^(?:[+-]?(?:\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|[+-]?(?:inf|nan)\b|True\b|False\b|None\b)/i.exec(text.slice(i))?.[0];
    if (!token) return bad();
    i += token.length;
    return /^(true|false|none)$/i.test(token) ? { t: "name", v: token } : { t: "num", raw: token };
  }
  try {
    const v = value();
    skip();
    return i === text.length ? v : null;
  } catch {
    return null;
  }
}

function sameNumber(a: string, b: string) {
  if (/^[+-]?\d+$/.test(a) && /^[+-]?\d+$/.test(b)) return BigInt(a.replace("+", "")) === BigInt(b.replace("+", ""));
  const [x, y] = [a, b].map((s) => (/inf/i.test(s) ? (s[0] === "-" ? -Infinity : Infinity) : Number(s)));
  // 浮點數容許極小誤差，教師填 0.3 時 0.30000000000000004 也算對
  return x === y || Math.abs(x - y) <= 1e-9 * Math.max(Math.abs(x), Math.abs(y));
}

function same(a: Literal, b: Literal): boolean {
  if (a.t === "num" && b.t === "num") return sameNumber(a.raw, b.raw);
  if ((a.t === "str" && b.t === "str") || (a.t === "name" && b.t === "name")) return a.v === b.v;
  if (a.t === "dict" && b.t === "dict") return sameUnordered(a.items, b.items, (x, y) => same(x[0], y[0]) && same(x[1], y[1]));
  if (a.t === "set" && b.t === "set") return sameUnordered(a.items, b.items, same);
  if ((a.t === "list" && b.t === "list") || (a.t === "tuple" && b.t === "tuple")) {
    return a.items.length === b.items.length && a.items.every((x, i) => same(x, b.items[i]));
  }
  return false;
}

function sameUnordered<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean) {
  const rest = [...b];
  return (
    a.length === b.length &&
    a.every((x) => {
      const i = rest.findIndex((y) => eq(x, y));
      if (i >= 0) rest.splice(i, 1);
      return i >= 0;
    })
  );
}

/** 函式題比較「值」，空格、引號、dict 順序不影響；標準輸入題比較輸出文字，只忽略結尾換行 */
export function matches(mode: CodeTestMode, actual: string, expected: string): boolean {
  if (mode === "stdin") return newlines(actual).replace(/\n+$/, "") === newlines(expected).replace(/\n+$/, "");
  const [a, b] = [actual.trim(), expected.trim()];
  if (a === b) return true;
  const [x, y] = [parseLiteral(a), parseLiteral(b)];
  return !!x && !!y && same(x, y);
}

export function judge(mode: CodeTestMode, cases: CodeTestCase[], outcomes: CodeTestOutcome[]): CodeTestResult[] {
  return cases.map((c, i) => ({ ...c, ...outcomes[i], passed: outcomes[i].status === "ok" && matches(mode, outcomes[i].actual, c.expected) }));
}

/** 總分 = 滿分 ×（正確性比重 × 通過率 ＋ 品質比重 × 品質分數），四捨五入到小數一位 */
export function codeTestScore(v: { maxScore: number; weight: number; passed: number; total: number; quality: number }): number {
  const quality = Math.max(0, Math.min(100, v.quality));
  const percent = v.weight * (v.passed / v.total) + ((100 - v.weight) * quality) / 100;
  return Math.round((v.maxScore * percent) / 10) / 10;
}

/** 找出要執行的程式：剛好一份 .py，而且長度在上限內 */
export function pickSource(files: { name: string; bytes: Uint8Array }[]): { ok: true; source: string } | { ok: false; reason: string } {
  const py = files.filter((f) => /\.py$/i.test(f.name));
  if (!py.length) return { ok: false, reason: "沒有繳交 .py 檔" };
  if (py.length > 1) return { ok: false, reason: "繳交了超過一份 .py 檔" };
  const source = new TextDecoder("utf-8").decode(py[0].bytes); // TextDecoder 會去掉 BOM
  if (!source.trim()) return { ok: false, reason: "程式檔是空的" };
  if (source.length > MAX_SOURCE_CHARS) return { ok: false, reason: `程式超過 ${MAX_SOURCE_CHARS.toLocaleString("en-US")} 字，太長無法執行測試` };
  return { ok: true, source };
}
