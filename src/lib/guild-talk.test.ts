import { describe, expect, it } from "vitest";
import { parsePage, postAbilities, talkHref } from "./guild-talk";

const post = { is_mine: true, deleted: false, locked: false, hidden: false };

describe("交流文章的操作", () => {
  it("發文者可以編輯、刪除、標記，但不能管理", () => {
    expect(postAbilities(post, false)).toEqual({ reply: true, edit: true, editReplies: true, remove: true, solve: true, moderate: false });
  });
  it("同學只能回覆", () => {
    expect(postAbilities({ ...post, is_mine: false }, false)).toMatchObject({ reply: true, edit: false, remove: false, solve: false });
  });
  it("鎖定後沒有人能回覆，發文者也不能編輯", () => {
    expect(postAbilities({ ...post, locked: true }, false)).toMatchObject({ reply: false, edit: false, editReplies: false, remove: true });
    expect(postAbilities({ ...post, locked: true }, true).reply).toBe(false);
  });
  it("教師管理別人的文章，但不能代為編輯或刪除", () => {
    expect(postAbilities({ ...post, is_mine: false, hidden: true }, true)).toMatchObject({ reply: true, edit: false, remove: false, solve: true, moderate: true });
  });
  it("已刪除的文章不能再操作", () => {
    expect(postAbilities({ ...post, deleted: true }, true)).toMatchObject({ reply: false, edit: false, remove: false, solve: false, moderate: false });
  });
});

describe("交流列表的網址", () => {
  it("頁碼不正確時回到第一頁", () => {
    expect([undefined, "0", "-1", "abc", ["2"], "3"].map(parsePage)).toEqual([1, 1, 1, 1, 1, 3]);
  });
  it("只帶需要的參數", () => {
    expect(talkHref("c")).toBe("/courses/c/guild/talk");
    expect(talkHref("c", { quest: "q", page: 2 })).toBe("/courses/c/guild/talk?quest=q&page=2");
  });
});
