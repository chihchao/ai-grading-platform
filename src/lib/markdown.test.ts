import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "@/components/markdown";
import { isTooComplex, markdownToText } from "./markdown";

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text }));

describe("Markdown 顯示", () => {
  it("支援基本語法，單次換行照樣換行", () => {
    expect(html("# 標題\n\n- 甲\n- 乙")).toMatch(/<h3>標題<\/h3>[\s\S]*<ul>[\s\S]*<li>甲<\/li>/);
    expect(html("第一行\n第二行")).toMatch(/第一行<br\/>\s*第二行/);
    expect(html("```\n#include <a>\n```")).toContain("<pre><code>#include &lt;a&gt;");
    expect(html("|a|b|\n|-|-|\n|1|2|")).toContain("<td>1</td>");
  });
  it("緊接中文的粗體有效，單個波浪號不是刪除線", () => {
    expect(html("**重點：**請準時")).toContain("<strong>重點：</strong>請準時");
    expect(html("3~5 分、10~20 分")).not.toContain("<del>");
  });
  it("網址後面的中文不算在連結裡", () => {
    const out = html("請看https://a.tw/x_y_z?y=1。謝謝，或 https://b.tw/q，再見");
    expect(out).toContain('href="https://a.tw/x_y_z?y=1"');
    expect(out).toContain("</a>。謝謝");
    expect(out).toContain('href="https://b.tw/q"');
    expect(html("[說明](https://c.tw)")).toContain(">說明</a>");
  });
  it("不執行 HTML、不接受危險連結、不載入圖片", () => {
    expect(html('<script>alert(1)</script> <img src=x onerror="a()">')).not.toMatch(/<script|<img/);
    expect(html("[x](javascript:alert(1))")).not.toContain("javascript:");
    const img = html("![圖](https://evil.tw/a.png)");
    expect(img).not.toContain("<img");
    expect(img).toContain('href="https://evil.tw/a.png"');
  });
  it("刻意製造的深層巢狀或密集符號改用純文字", () => {
    for (const bad of [">".repeat(20000), "- ".repeat(10000), "[".repeat(20000), "*".repeat(9999) + "a", "*a_ ".repeat(12000)]) {
      expect(isTooComplex(bad)).toBe(true);
      expect(html(bad)).toContain("whitespace-pre-wrap");
    }
    expect(isTooComplex("> - 1. 一般內容\n---\n**粗體**")).toBe(false);
  });
});

it("摘要只留文字", () => {
  expect(markdownToText("## 通知\n\n請看 **[說明](https://a.tw)**\n- 甲\n- `乙`")).toBe("通知 請看 說明 甲 乙");
});
