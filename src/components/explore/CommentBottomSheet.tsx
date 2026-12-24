"use client";

import React, { useState } from "react";
import { Loader2, Send, Trash2, User, X } from "lucide-react";
import { formatRelativeTime, type ExploreCommentItem } from "@/lib/explore-media";

interface CommentBottomSheetProps {
  postTitle: string;
  comments: ExploreCommentItem[];
  currentUserId: string | null;
  onAddComment: (text: string) => Promise<boolean>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onClose: () => void;
}

export function CommentBottomSheet({
  postTitle,
  comments,
  currentUserId,
  onAddComment,
  onDeleteComment,
  onClose,
}: CommentBottomSheetProps) {
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onAddComment(trimmed);
      if (ok) setBody("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      {/* Height adapts dynamically to comment content size */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[402px] flex-col rounded-t-3xl border-t border-x border-[#E0E5E9] bg-[#FAFAFA] shadow-2xl transition-all max-h-[85dvh]"
      >
        <div className="flex flex-col items-center pt-2.5 pb-2 px-4 border-b border-[#E0E5E9]">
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
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5">
          {comments.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-semibold text-[#1C1C1E]">No comments yet</p>
              <p className="mt-1 text-xs text-[#768190]">
                Be the first to share a comment.
              </p>
            </div>
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className="flex items-start gap-2.5">
                {comment.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={comment.avatar_url}
                    alt={comment.username}
                    className="h-8 w-8 shrink-0 rounded-full border border-[#E0E5E9] object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E7EAEE] text-[#37BD6B]">
                    <User className="h-4 w-4" />
                  </div>
                )}

                <div className="min-w-0 flex-1 rounded-2xl bg-[#FFFFFF] border border-[#E0E5E9] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#1C1C1E]">
                      @{comment.username}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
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
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-end gap-2 border-t border-[#E0E5E9] bg-[#FFFFFF] px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+14px)]"
        >
          <textarea
            rows={1}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Add a comment..."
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
  );
}
