import remarkBreaks from "remark-breaks";
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified, type PluggableList } from "unified";
import { splitLinks } from "./announcements";

type Node = { type: string; value?: string; alt?: string | null; url?: string; children?: Node[] };

/** 超過這個層數就不解析，避免刻意製造的深層巢狀拖垮頁面 */
const MAX_DEPTH = 30;
const MAX_MARKS = 1500;

const linkNodes = (text: string): Node[] =>
  splitLinks(text).map((p) => (p.href ? { type: "link", url: p.href, children: [{ type: "text", value: p.text }] } : { type: "text", value: p.text }));

/**
 * GFM 的自動連結以空白斷字，中文裡「網址。謝謝」會整段變成連結、「請看https://」又不會變。
 * 改用自己的規則重新切一次；使用者自己寫的 [文字](網址) 不受影響。
 */
function remarkLinks() {
  return (tree: Node) => {
    const visit = (node: Node) => {
      node.children = node.children?.flatMap((child) => {
        if (child.type === "text") return linkNodes(child.value ?? "");
        if (child.type !== "link") {
          visit(child);
          return [child];
        }
        const only = child.children?.length === 1 ? child.children[0] : null;
        return only?.type === "text" && only.value === child.url ? linkNodes(only.value ?? "") : [child];
      });
    };
    visit(tree);
  };
}

const syntax: PluggableList = [
  [remarkGfm, { singleTilde: false }], // 「3~5 分、10~20 分」不是刪除線
  remarkCjkFriendly, // 讓「**重點：**內容」這種緊接中文的粗體有效
];

export const remarkPlugins: PluggableList = [...syntax, remarkBreaks, remarkLinks];

/** 巢狀太深或符號太密的內容改用純文字顯示；同一段裡的符號越多，解析時間以平方增加 */
export function isTooComplex(text: string): boolean {
  return (
    text.split("\n").some((line) => {
      const lead = /^(?:[ \t]|>|[-*+](?=[ \t])|\d{1,9}[.)](?=[ \t]))*/.exec(line)![0];
      return (lead.match(/>|[-*+]|\d+[.)]/g)?.length ?? 0) > MAX_DEPTH || lead.length > 200;
    }) ||
    /[[(*_~]{100}/.test(text) ||
    text.split(/\n\s*\n/).some((block) => (block.match(/[*_[]/g)?.length ?? 0) > MAX_MARKS)
  );
}

const parser = unified().use(remarkParse).use(syntax);

/** 列表摘要用：去掉 Markdown 符號，只留文字 */
export function markdownToText(markdown: string): string {
  const source = markdown.slice(0, 1000);
  if (isTooComplex(source)) return source;
  const read = (n: Node): string => {
    if (n.children) return n.children.map(read).join(["paragraph", "heading", "link", "strong", "emphasis", "delete"].includes(n.type) ? "" : " ");
    return n.type === "break" ? " " : (n.value ?? n.alt ?? "");
  };
  return read(parser.parse(source) as Node).replace(/\s+/g, " ").trim();
}
