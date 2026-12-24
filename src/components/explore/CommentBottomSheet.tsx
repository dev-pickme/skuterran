"use client";

import React, { useMemo, useRef, useState } from "react";
import { Loader2, Reply, Send, Trash2, User, X } from "lucide-react";
import { formatRelativeTime, type ExploreCommentItem } from "@/lib/explore-media";

export interface ReplyTarget {
  parentId: string;
  username: string;
}

interface CommentBottomSheetProps {
  postTitle: string;
  comments: ExploreCommentItem[];
  currentUserId: string | null;
  initialReplyTarget?: ReplyTarget | null;
  onAddComment: (text: string, parentId?: string | null) => Promise<boolean>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onClose: () => void;
}

export function CommentBottomSheet({
  postTitle,
  comments,
  currentUserId,
  initialReplyTarget = null,
  onAddComment,
  onDeleteComment,
  onClose,
}: CommentBottomSheetProps) {
  const [body, setBody] = useState("");
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(
    initialReplyTarget
  );
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { topLevelComments, repliesByParentId } = useMemo(() => {
    const topIds = new Set<string>();
    const top: ExploreCommentItem[] = [];
    const grouped = new Map<string, ExploreCommentItem[]>();

    for (const c of comments) {
      if (!c.parent_id) {
        topIds.add(c.id);
        top.push(c);
      }
    }

    // Group replies chronologically oldest-first beneath their root comment
    const replyRows = comments
      .filter((c) => Boolean(c.parent_id))
      .slice()
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );

    for (const r of replyRows) {
      const pid = r.parent_id!;
      if (topIds.has(pid)) {
        const list = grouped.get(pid) ?? [];
        list.push(r);
        grouped.set(pid, list);
      } else {
        // Fallback if parent was filtered/missing: surface as top-level
        top.push(r);
      }
    }

    return { topLevelComments: top, repliesByParentId: grouped };
  }, [comments]);

  const startReply = (parentId: string, username: string) => {
    setReplyTarget({ parentId, username });
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onAddComment(trimmed, replyTarget?.parentId ?? null);
      if (ok) {
        setBody("");
        setReplyTarget(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderCommentCard = (
    comment: ExploreCommentItem,
    rootParentId: string,
    isReply = false
  ) => (
    <div key={comment.id} className="flex items-start gap-2.5">
      {comment.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={comment.avatar_url}
          alt={comment.username}
          className={`${
            isReply ? "h-7 w-7" : "h-8 w-8"
          } shrink-0 rounded-full border border-[#E6EAEF] object-cover`}
        />
      ) : (
        <div
          className={`flex ${
            isReply ? "h-7 w-7" : "h-8 w-8"
          } shrink-0 items-center justify-center rounded-full bg-[#E7EAEE] text-[#37BD6B]`}
        >
          <User className={isReply ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="rounded-2xl border border-[#E6EAEF] bg-white px-3 py-2 shadow-[0_1px_6px_rgba(28,28,30,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-bold text-[#1C1C1E]">
              @{comment.username}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[10px] text-[#768190]">
                {formatRelativeTime(comment.created_at)}
              </span>
              {currentUserId === comment.user_id && (
                <button
                  type="button"
                  disabled={deletingId === comment.id}
                  onClick={async () => {
                    setDeletingId(comment.id);
                    try {
                      await onDeleteComment(comment.id);
                    } finally {
                      setDeletingId(null);
                    }
                  }}
                  aria-label="Delete comment"
                  className="text-[#768190] hover:text-[#F06464]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#1C1C1E]">
            {comment.body}
          </p>
        </div>

        <div className="mt-1 flex items-center gap-3 px-2">
          <button
            type="button"
            onClick={() => startReply(rootParentId, comment.username)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#768190] transition-colors hover:text-[#37BD6B]"
          >
            <Reply className="h-3 w-3" />
            <span>Reply</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-end justify-center bg-black/40 backdrop-blur-[6px]"
      onClick={onClose}
    >
      {/* Height adapts dynamically to comment content size */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[402px] flex-col rounded-t-3xl border-t border-x border-[#E6EAEF] bg-[#FEFFFF] shadow-[0_-12px_40px_rgba(28,28,30,0.16)] transition-all max-h-[85dvh]"
      >
        <div className="flex flex-col items-center border-b border-[#E6EAEF] px-4 pt-2.5 pb-2">
          <div className="mb-2 h-1 w-10 rounded-full bg-[#D0D6DD]" />
          <div className="flex w-full items-center justify-between">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#1C1C1E]">Comments</h2>
              <p className="truncate text-[11px] text-[#768190]">{postTitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comments"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#768190] hover:bg-[#E7EAEE] hover:text-[#1C1C1E]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Dynamic-height comment list: grows smoothly with comment content up to max-h */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3">
          {topLevelComments.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-semibold text-[#1C1C1E]">No comments yet</p>
              <p className="mt-1 text-xs text-[#768190]">
                Be the first to share a comment.
              </p>
            </div>
          ) : (
            topLevelComments.map((comment) => {
              const replies = repliesByParentId.get(comment.id) ?? [];
              return (
                <div key={comment.id} className="space-y-2">
                  {renderCommentCard(comment, comment.id, false)}
                  {replies.length > 0 && (
                    <div className="ml-8 space-y-2.5 border-l-2 border-[#E6EAEF] pl-3">
                      {replies.map((reply) =>
                        renderCommentCard(reply, comment.id, true)
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-[#E6EAEF] bg-[#FFFFFF]">
          {replyTarget && (
            <div className="flex items-center justify-between border-b border-[#E6EAEF] bg-[#F3F5F7] px-4 py-1.5 text-xs">
              <span className="truncate text-[#768190]">
                Replying to{" "}
                <strong className="text-[#1C1C1E]">
                  @{replyTarget.username}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="Cancel reply"
                className="text-[#768190] hover:text-[#1C1C1E]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 px-4 py-3 pb-[max(14px,calc(env(safe-area-inset-bottom)+4px))]"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                replyTarget
                  ? `Reply to @${replyTarget.username}...`
                  : "Add a comment..."
              }
              maxLength={500}
              className="max-h-28 min-h-[40px] flex-1 resize-none rounded-2xl border border-[#E0E5E9] bg-[#F3F5F7] px-3.5 py-2.5 text-sm text-[#1C1C1E] placeholder-[#768190] focus:border-[#37BD6B] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!body.trim() || submitting}
              aria-label="Post comment"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#37BD6B] text-white transition-opacity disabled:opacity-40"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
