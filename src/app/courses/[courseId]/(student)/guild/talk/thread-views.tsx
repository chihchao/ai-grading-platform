"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import {
  createTalkReply,
  deleteTalkPost,
  deleteTalkReply,
  hideTalkReply,
  moderateTalkPost,
  setTalkPostSolved,
  updateTalkPost,
  updateTalkReply,
} from "@/app/actions/guild-talk";
import type { ActionResult } from "@/app/actions/result";
import { ActionButton } from "@/components/action-button";
import { LinkedText } from "@/components/linked-text";
import { talkHref, type postAbilities } from "@/lib/guild-talk";
import { PanelLink, usePanelReplace } from "../../panel-link";
import { PostFields, type QuestOption } from "./post-form";

const SMALL = "btn-ghost px-3 py-1.5";

export function PostCard({
  courseId,
  post,
  can,
  quests,
  quest,
  meta,
}: {
  courseId: string;
  post: { id: string; title: string; body: string; assignmentId: string; pinned: boolean; locked: boolean; hidden: boolean; solved: boolean; deleted: boolean };
  can: ReturnType<typeof postAbilities>;
  /** 編輯時可以選的任務 */
  quests: QuestOption[];
  quest: { title: string; href: string } | null;
  meta: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const replace = usePanelReplace();

  if (editing && can.edit) {
    return (
      <PostFields
        quests={quests}
        initial={{ title: post.title, body: post.body, assignmentId: post.assignmentId }}
        submitLabel="儲存文章"
        onCancel={() => setEditing(false)}
        onSubmit={async (v) => {
          const r = await updateTalkPost(post.id, v);
          if (r.ok) setEditing(false);
          return r;
        }}
      />
    );
  }
  return (
    <article className={`card p-5 ${post.pinned ? "border-gold/60" : ""}`}>
      <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
        {post.pinned && <span className="chip bg-accent-soft text-accent">📌 置頂</span>}
        {post.solved && <span className="chip bg-good-soft text-good">✓ 已解決</span>}
        {post.locked && <span className="chip bg-surface-2 text-ink-soft">🔒 已鎖定</span>}
        {post.hidden && <span className="chip bg-surface-2 text-ink-soft">老師已隱藏，其他同學看不到</span>}
      </div>
      <h2 className={`heading mt-1 text-xl leading-snug break-words ${post.deleted ? "text-ink-soft" : ""}`}>{post.title}</h2>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">{meta}</div>
      {post.body && (
        <p className="mt-3 text-[15px] leading-relaxed break-words whitespace-pre-wrap">
          <LinkedText text={post.body} />
        </p>
      )}
      {quest && (
        <PanelLink href={quest.href} className={`${SMALL} mt-3 max-w-full`}>
          <span className="truncate">前往任務：{quest.title}</span>
        </PanelLink>
      )}
      {(can.solve || can.edit || can.remove) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {can.solve && (
            <ActionButton className={SMALL} action={() => setTalkPostSolved(post.id, !post.solved)}>
              {post.solved ? "取消已解決" : "✓ 標記已解決"}
            </ActionButton>
          )}
          {can.edit && (
            <button type="button" className={SMALL} onClick={() => setEditing(true)}>
              編輯
            </button>
          )}
          {can.remove && (
            <ActionButton
              className="btn-danger px-3 py-1.5"
              confirm="確定刪除這篇文章？刪除後無法復原；已經有的回覆會保留。"
              action={() => deleteTalkPost(post.id)}
              onDone={() => replace(talkHref(courseId))}
            >
              刪除
            </ActionButton>
          )}
        </div>
      )}
      {can.moderate && (
        <div role="group" aria-label="教師管理" className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="text-xs text-ink-soft">教師管理</span>
          <ActionButton className={SMALL} action={() => moderateTalkPost(post.id, { pinned: !post.pinned })}>
            {post.pinned ? "取消置頂" : "置頂"}
          </ActionButton>
          <ActionButton className={SMALL} action={() => moderateTalkPost(post.id, { locked: !post.locked })}>
            {post.locked ? "解除鎖定" : "鎖定"}
          </ActionButton>
          <ActionButton className={SMALL} action={() => moderateTalkPost(post.id, { hidden: !post.hidden })}>
            {post.hidden ? "取消隱藏" : "隱藏"}
          </ActionButton>
        </div>
      )}
    </article>
  );
}

export function ReplyCard({
  reply,
  canEdit,
  canDelete,
  canHide,
  meta,
}: {
  reply: { id: string; body: string; hidden: boolean };
  canEdit: boolean;
  canDelete: boolean;
  canHide: boolean;
  meta: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <article className={`card p-4 ${reply.hidden ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
        {meta}
        {reply.hidden && <span className="chip bg-surface-2">老師已隱藏，其他同學看不到</span>}
      </div>
      {editing && canEdit ? (
        <div className="mt-2">
          <ReplyFields
            label="編輯回覆"
            initial={reply.body}
            submitLabel="儲存回覆"
            onCancel={() => setEditing(false)}
            onSubmit={async (body) => {
              const r = await updateTalkReply(reply.id, body);
              if (r.ok) setEditing(false);
              return r;
            }}
          />
        </div>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-relaxed break-words whitespace-pre-wrap">
            <LinkedText text={reply.body} />
          </p>
          {(canEdit || canDelete || canHide) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {canEdit && (
                <button type="button" className={SMALL} onClick={() => setEditing(true)}>
                  編輯
                </button>
              )}
              {canDelete && (
                <ActionButton className={SMALL} confirm="確定刪除這則回覆？刪除後無法復原。" action={() => deleteTalkReply(reply.id)}>
                  刪除
                </ActionButton>
              )}
              {canHide && (
                <ActionButton className={SMALL} action={() => hideTalkReply(reply.id, !reply.hidden)}>
                  {reply.hidden ? "取消隱藏" : "隱藏"}
                </ActionButton>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
}

export function ReplyForm({ postId }: { postId: string }) {
  return (
    <div className="card p-4">
      <ReplyFields label="寫下回覆（請勿貼答案）" initial="" submitLabel="送出回覆" onSubmit={(body) => createTalkReply(postId, body)} />
    </div>
  );
}

function ReplyFields({
  label,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  label: string;
  initial: string;
  submitLabel: string;
  onSubmit: (body: string) => Promise<ActionResult>;
  onCancel?: () => void;
}) {
  const uid = useId();
  const [body, setBody] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await onSubmit(body);
          if (!r.ok) setError(r.error);
          else setBody(initial);
        });
      }}
    >
      <div>
        <label className="label" htmlFor={uid}>{label}</label>
        <textarea id={uid} className="input min-h-24" value={body} onChange={(e) => setBody(e.target.value)} maxLength={20000} required />
      </div>
      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{error}</p>}
      <div className="flex gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "處理中…" : submitLabel}</button>
        {onCancel && (
          <button type="button" className="btn-ghost" disabled={pending} onClick={onCancel}>
            取消
          </button>
        )}
      </div>
    </form>
  );
}
