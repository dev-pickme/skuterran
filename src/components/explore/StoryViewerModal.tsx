"use client";

import React, { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
  User,
  X,
} from "lucide-react";
import { formatRelativeTime, type ExploreStoryItem } from "@/lib/explore-media";

interface StoryViewerModalProps {
  stories: ExploreStoryItem[];
  initialIndex: number;
  currentUserId: string | null;
  onToggleLike: (story: ExploreStoryItem) => Promise<void>;
  onAddComment: (storyId: string, body: string) => Promise<boolean>;
  onDeleteStory: (storyId: string) => Promise<void>;
  onClose: () => void;
}

export function StoryViewerModal({
  stories,
  initialIndex,
  currentUserId,
  onToggleLike,
  onAddComment,
  onDeleteStory,
  onClose,
}: StoryViewerModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [commentText, setCommentText] = useState("");
  const [sending, setSending] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (index >= stories.length) {
      if (stories.length === 0) onClose();
      else setIndex(stories.length - 1);
    }
  }, [index, stories.length, onClose]);

  const story = stories[index];
  if (!story) return null;

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const ok = await onAddComment(story.id, trimmed);
      if (ok) {
        setCommentText("");
        setShowComments(true);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1400] flex items-center justify-center bg-black">
      <div className="relative flex h-dvh w-full max-w-[402px] flex-col overflow-hidden bg-[#0B0D10]">
        {/* Progress Bars */}
        <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+14px)] z-30 flex gap-1">
          {stories.map((s, idx) => (
            <div
              key={s.id}
              className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
            >
              <div
                className={`h-full transition-all ${
                  idx <= index ? "w-full bg-[#B6FF29]" : "w-0"
                }`}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+26px)] z-30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {story.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={story.avatar_url}
                alt={story.username}
                className="h-9 w-9 shrink-0 rounded-full border border-[#B6FF29] object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#B6FF29] bg-[#15191F] text-[#B6FF29]">
                <User className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">
                @{story.username}
              </p>
              <p className="text-[10px] text-white/75">
                {formatRelativeTime(story.created_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {currentUserId === story.user_id && (
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await onDeleteStory(story.id);
                  } finally {
                    setDeleting(false);
                  }
                }}
                aria-label="Delete story"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white hover:text-[#F06464]"
              >
                {deleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close story"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Story Image */}
        <div className="relative flex-1 flex items-center justify-center bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={story.image_url}
            alt={`${story.username}'s story`}
            className="max-h-full w-full object-contain"
          />

          {/* Tap left / right */}
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              aria-label="Previous story"
              className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {index < stories.length - 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(stories.length - 1, i + 1))}
              aria-label="Next story"
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Bottom Caption + Comments Drawer + Like/Reply Bar */}
        <div className="z-30 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+18px)] space-y-2.5">
          {story.caption && (
            <p className="text-xs leading-relaxed text-white">
              {story.caption}
            </p>
          )}

          {showComments && (
            <div className="max-h-40 overflow-y-auto rounded-2xl bg-black/65 border border-white/15 p-3 space-y-2">
              {story.comments.length === 0 ? (
                <p className="text-center text-[11px] text-white/60">
                  No comments yet.
                </p>
              ) : (
                story.comments.map((c) => (
                  <div key={c.id} className="text-xs text-white">
                    <span className="font-bold text-[#B6FF29] mr-1.5">
                      @{c.username}
                    </span>
                    <span className="break-words text-white/90">{c.body}</span>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <form onSubmit={handleSendComment} className="flex flex-1 items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Comment on story..."
                maxLength={300}
                className="h-10 flex-1 rounded-full border border-white/25 bg-white/10 px-4 text-xs text-white placeholder-white/60 focus:border-[#B6FF29] focus:outline-none"
              />
              {commentText.trim() && (
                <button
                  type="submit"
                  disabled={sending}
                  aria-label="Send story comment"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#37BD6B] text-white"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              )}
            </form>

            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              aria-label="Toggle story comments"
              className="flex h-10 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{story.comments.length}</span>
            </button>

            <button
              type="button"
              onClick={() => void onToggleLike(story)}
              aria-label="Like story"
              className={`flex h-10 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                story.liked_by_me
                  ? "border-[#F06464] bg-[#F06464]/20 text-[#F06464]"
                  : "border-white/20 bg-white/10 text-white"
              }`}
            >
              <Heart
                className={`h-4 w-4 ${story.liked_by_me ? "fill-current" : ""}`}
              />
              <span>{story.likes_count}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
