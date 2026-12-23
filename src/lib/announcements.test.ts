import { describe, expect, it } from "vitest";
import { newestTime, sortAnnouncements, splitLinks, unreadIds } from "./announcements";

const item = (id: string, created_at: string, more = {}) => ({ id, created_at, pinned: false, created_by: "teacher", ...more });
const items = [
  item("old", "2026-12-01T00:00:00+00:00", { pinned: true }),
  item("mid", "2026-12-10T00:00:00.12+00:00"),
  item("new", "2026-12-20T00:00:00+00:00"),
];

describe("公告", () => {
  it("置頂在前，其餘由新到舊", () => {
    expect(sortAnnouncements(items).map((a) => a.id)).toEqual(["old", "new", "mid"]);
  });

  it("沒看過時全部未讀；看過後只有之後發布的未讀；自己發布的不算", () => {
    expect(unreadIds(items, null, "me")).toEqual(["old", "mid", "new"]);
    expect(unreadIds(items, "2026-12-10T00:00:00.12+00:00", "me")).toEqual(["new"]);
    expect(unreadIds(items, null, "teacher")).toEqual([]);
  });

  it("標記到最新一則就全部已讀，不受置頂順序影響", () => {
    expect(unreadIds(items, newestTime(sortAnnouncements(items)), "me")).toEqual([]);
    expect(newestTime([])).toBeNull();
  });
});

describe("內文網址", () => {
  it("切出網址，不含後面的標點", () => {
    expect(splitLinks("請看https://a.tw/x?y=1。謝謝")).toEqual([
      { text: "請看" },
      { text: "https://a.tw/x?y=1", href: "https://a.tw/x?y=1" },
      { text: "。謝謝" },
    ]);
    expect(splitLinks("(http://b.tw).")[1]).toEqual({ text: "http://b.tw", href: "http://b.tw" });
  });

  it("其他協定與沒有網址的文字保持原樣", () => {
    expect(splitLinks("javascript:alert(1)")).toEqual([{ text: "javascript:alert(1)" }]);
    expect(splitLinks("")).toEqual([]);
  });
});
