/** 找出會刪除既有資料的 SQL。寧可多標，不可漏掉。 */

const RISKS = [
  [/^drop\s+(table|schema|type|domain|sequence|materialized\s+view|extension|owned|database)\b/, "刪除資料表或其他物件"],
  [/^drop\b.*\bcascade\b/, "連帶刪除（cascade）"],
  // 「column」可以省略；只刪限制、預設值等不影響資料
  [/^alter\s+(foreign\s+)?table\b.*\bdrop\s+(?!(constraint|default|not|identity|expression)\b)/, "刪除欄位"],
  [/^alter\s+(foreign\s+)?table\b.*\balter\s+(column\s+)?\S+\s+(set\s+data\s+)?type\b/, "變更欄位型別"],
  [/^truncate\b/, "清空資料表"],
  [/^(with\b.*\b)?delete\s+from\b/, "刪除資料列"],
];

/** 去掉註解與字串；函式本體只是定義、不會在套用時執行，也去掉，但 do 區塊會執行，要保留 */
function strip(sql) {
  const token = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|\$(\w*)\$([\s\S]*?)\$\1\$/g;
  return sql.replace(token, (whole, _tag, body, offset) => {
    if (body === undefined) return " ";
    const runs = /\bdo\s+(language\s+\w+\s+)?$/i.test(sql.slice(0, offset));
    return runs ? ` ; ${strip(body).replace(/\b(begin|then|else|loop)\b/gi, ";")} ; ` : " ";
  });
}

/** @param {string} sql @returns {{ reason: string, statement: string }[]} */
export function findRisks(sql) {
  return strip(sql)
    .split(";")
    .map((s) => s.trim().replace(/\s+/g, " "))
    .flatMap((statement) => {
      const hit = RISKS.find(([pattern]) => pattern.test(statement.toLowerCase()));
      return hit ? [{ reason: hit[1], statement: statement.slice(0, 160) }] : [];
    });
}
