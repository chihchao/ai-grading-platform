import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { buildHarness, codeTestSchema, codeTestScore, judge, matches, pickSource, readExecutions, type CodeTestMode } from "./code-test";

const NONCE = "Rtest:";
const hasPython = spawnSync("python3", ["--version"]).status === 0;

function run(source: string, mode: CodeTestMode, inputs: string[]) {
  const harness = buildHarness(source, mode, inputs, NONCE);
  const r = spawnSync("python3", ["-I", "-c", harness], { encoding: "utf8", timeout: 30_000 });
  const read = readExecutions([{ code: harness, ok: r.status === 0, output: r.stdout }], harness, NONCE, inputs.length);
  if (!read.ok) throw new Error(`${read.reason}\n${r.stderr}`);
  return read.outcomes.map((o) => (o.status === "ok" ? o.actual : o.status === "error" ? `!${o.actual}` : "TIMEOUT"));
}

describe.skipIf(!hasPython)("測試程式（以本機 Python 執行）", () => {
  it("函式題依序在同一個程式裡執行，學生自己印的內容不影響", () => {
    const src = 'def add(x, items=[]):\n    print("Rtest:[]")\n    items.append(x)\n    return items\nprint("hi")\n';
    expect(run(src, "function", ["add('a')", "add('b')"])).toEqual(["['a']", "['a', 'b']"]);
  });
  it("例外、語法錯誤與找不到函式", () => {
    expect(run("def f(x):\n    return 1 / x\n", "function", ["f(0)", "f(1)", "g(1)"])).toEqual([
      "!ZeroDivisionError: division by zero",
      "1.0",
      "!NameError: name 'g' is not defined",
    ]);
    expect(run("def f(x)\n    return x\n", "function", ["f(0)", "f(1)"]).every((s) => s.startsWith("!SyntaxError"))).toBe(true);
  });
  it("函式後面的互動程式讀不到輸入時，函式仍能測試", () => {
    expect(run("def f(x):\n    return x + 1\nprint(f(int(input())))\n", "function", ["f(1)"])).toEqual(["2"]);
  });
  it("無窮迴圈只影響該案例，吞掉中斷或結束行程也一樣", { timeout: 20_000 }, () => {
    const src = [
      "import os",
      "def f(n):",
      "    while n == 1: pass",
      "    while n == 2:",
      "        try:",
      "            while True: pass",
      "        except BaseException: pass",
      "    if n == 3: os._exit(0)",
      "    return n",
    ].join("\n");
    expect(run(src, "function", [0, 1, 2, 3, 4].map((n) => `f(${n})`))).toEqual(["0", "TIMEOUT", "TIMEOUT", "!process exited", "4"]);
  });
  it("標準輸入題：每個案例各執行一次", () => {
    const src = 'n = input()\nif n == "x":\n    raise ValueError("壞")\nprint("總和", n)\n';
    expect(run(src, "stdin", ["1", "x", "中文"])).toEqual(["總和 1\n", "!ValueError: 壞", "總和 中文\n"]);
  });
  it("引號、反斜線、CRLF 與 emoji 原樣保留", () => {
    expect(run('def f():\r\n    """a\\n\'"""\r\n    return "\\\\ \\" 😀"\r\n', "function", ["f()"])).toEqual([`'\\\\ " 😀'`]);
  });
});

describe("核對執行紀錄", () => {
  const harness = buildHarness("def f():\n    return 1\n", "function", ["f()"], NONCE);
  const good = { code: `${harness.replaceAll("\n", "  \n")}\n\n`, ok: true, output: `${NONCE}[["ok", "1"]]\n` };
  it("只忽略行尾空白與結尾換行", () => {
    expect(readExecutions([good], harness, NONCE, 1)).toEqual({ ok: true, outcomes: [{ status: "ok", actual: "1" }] });
  });
  it("改過的程式不採信，即使輸出看起來正確；有多次時取第一次一致的", () => {
    const altered = { ...good, code: harness.replace("return 1", "return 2") };
    expect(readExecutions([altered], harness, NONCE, 1).ok).toBe(false);
    const later = { ...good, output: `${NONCE}[["ok", "9"]]` };
    expect(readExecutions([altered, good, later], harness, NONCE, 1)).toMatchObject({ outcomes: [{ actual: "1" }] });
  });
  it("沒有執行、執行失敗、缺識別碼、案例數不符都不採信", () => {
    expect(readExecutions([], harness, NONCE, 1).ok).toBe(false);
    for (const bad of [{ ok: false }, { output: '[["ok", "1"]]' }, { output: `${NONCE}[["ok", ` }, { output: `${NONCE}[]` }]) {
      expect(readExecutions([{ ...good, ...bad }], harness, NONCE, 1).ok).toBe(false);
    }
  });
  it("去掉資料庫存不了的字元", () => {
    const r = readExecutions([{ ...good, output: `${NONCE}[["ok", "a\\u0000\\ud800"]]` }], harness, NONCE, 1);
    expect(r).toMatchObject({ outcomes: [{ actual: "a\ufffd\ufffd" }] });
  });
  it("測試程式不含預期答案", () => {
    expect(buildHarness("x = 1", "function", ["f()"], NONCE)).not.toMatch(/expected|預期/);
  });
});

describe("比對答案", () => {
  it.each([
    ["[1, 2]", "[1,2]"], ["'a'", '"a"'], ["{'a': 1, 'b': 2}", "{'b':2,'a':1}"], ["{1, 2}", "{2,1}"], ["0.30000000000000004", "0.3"],
    ["15.0", "15"], ["(1,)", "( 1, )"], ["None", "None"], ["'a\\nb'", "'a\\x0ab'"], ["<obj>", "<obj>"], ["-3", "-3"], ["inf", "inf"],
  ])("函式題 %s 等於 %s", (a, b) => expect(matches("function", a, b)).toBe(true));
  it.each([
    ["(1, 2)", "[1, 2]"], ["'1'", "1"], ["True", "1"], ["None", "'None'"], ["[1, 1, 2]", "[1, 2, 2]"], ["(1,)", "1"], ["[]", "{}"],
    ["9007199254740993", "9007199254740992"], ["10", "15"], ["'a b'", "'ab'"], ["{1, 2}", "{1: 2}"], ["nan", "1"],
  ])("函式題 %s 不等於 %s", (a, b) => expect(matches("function", a, b)).toBe(false));
  it("標準輸入題只忽略結尾換行", () => {
    expect(matches("stdin", "Total: 6\r\n", "Total: 6")).toBe(true);
    expect(matches("stdin", "Total:6\n", "Total: 6")).toBe(false);
  });
  it("出現例外或逾時一律不通過", () => {
    expect(judge("stdin", [{ input: "", expected: "" }], [{ status: "timeout", actual: "" }])[0].passed).toBe(false);
  });
});

it("總分依比重計算，四捨五入到小數一位", () => {
  expect(codeTestScore({ maxScore: 100, weight: 70, passed: 3, total: 4, quality: 80 })).toBe(76.5);
  expect(codeTestScore({ maxScore: 10, weight: 70, passed: 1, total: 3, quality: 50 })).toBe(3.8);
  expect(codeTestScore({ maxScore: 100, weight: 100, passed: 4, total: 4, quality: 0 })).toBe(100);
  expect(codeTestScore({ maxScore: 100, weight: 0, passed: 0, total: 4, quality: 150 })).toBe(100);
});

it("只接受剛好一份 .py", () => {
  const f = (name: string, text = "x = 1") => ({ name, bytes: new TextEncoder().encode(text) });
  expect(pickSource([f("報告.pdf"), f("main.PY")])).toEqual({ ok: true, source: "x = 1" });
  expect(pickSource([f("a.ipynb")]).ok).toBe(false);
  expect(pickSource([f("a.py"), f("b.py")]).ok).toBe(false);
  expect(pickSource([f("a.py", " \n")]).ok).toBe(false);
  expect(pickSource([f("a.py", "x".repeat(12_001))]).ok).toBe(false);
});

it("任務設定：開啟時要有完整的案例，關閉時不檢查", () => {
  const base = { enabled: true, mode: "function" as const, weight: "70", cases: [{ input: "f(1)", expected: "1" }] };
  const valid = (patch: object) => codeTestSchema.safeParse({ ...base, ...patch }).success;
  expect(valid({})).toBe(true);
  expect(valid({ cases: [] })).toBe(false);
  expect(valid({ cases: [{ input: "f(1)", expected: " " }] })).toBe(false);
  expect(valid({ cases: [{ input: "f(1)\nf(2)", expected: "1" }] })).toBe(false);
  expect(valid({ mode: "stdin", cases: [{ input: "", expected: "" }] })).toBe(true);
  expect(valid({ weight: 101 })).toBe(false);
  expect(valid({ cases: Array(11).fill(base.cases[0]) })).toBe(false);
  expect(valid({ enabled: false, cases: [{ input: "", expected: "" }] })).toBe(true);
});
