"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
  User,
  X,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  formatRelativeTime,
  loadStoryViewers,
  recordStoryView,
  type ExploreStoryGroup,
  type ExploreStoryItem,
  type ExploreStoryViewerItem,
} from "@/lib/explore-media";

const STORY_DURATION_MS = 5000;

interface StoryViewerModalProps {
  groups: ExploreStoryGroup[];
  initialGroupIndex: number;
  initialStoryIndex?: number;
  currentUserId: string | null;
  onToggleLike: (story: ExploreStoryItem) => Promise<void>;
  onAddComment: (storyId: string, body: string) => Promise<boolean>;
  onDeleteStory: (storyId: string) => Promise<void>;
  onStoryViewed?: (storyId: string) => void;
  onClose: () => void;
}

export function StoryViewerModal({
  groups,
  initialGroupIndex,
  initialStoryIndex = 0,
  currentUserId,
  onToggleLike,
  onAddComment,
  onDeleteStory,
  onStoryViewed,
  onClose,
}: StoryViewerModalProps) {
  const [groupIndex, setGroupIndex] = useState(initialGroupIndex);
  const [storyIndex, setStoryIndex] = useState(initialStoryIndex);
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [sending, setSending] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<ExploreStoryViewerItem[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const recordedViewsRef = useRef<Set<string>>(new Set());

  // Keep groupIndex & storyIndex valid if a story is deleted
  useEffect(() => {
    if (groups.length === 0) {
      onClose();
      return;
    }
    if (groupIndex >= groups.length) {
      const nextG = groups.length - 1;
      setGroupIndex(nextG);
      setStoryIndex(Math.max(0, groups[nextG].stories.length - 1));
      setProgress(0);
      return;
    }
    const currentG = groups[groupIndex];
    if (storyIndex >= currentG.stories.length) {
      setStoryIndex(Math.max(0, currentG.stories.length - 1));
      setProgress(0);
    }
  }, [groups, groupIndex, storyIndex, onClose]);

  const currentGroup = groups[groupIndex];
  const story = currentGroup?.stories[storyIndex];

  useEffect(() => {
    if (story?.id) {
      onStoryViewed?.(story.id);
    }
  }, [story?.id, onStoryViewed]);

  // Record view for non-owners; fetch viewers list for story owner
  useEffect(() => {
    if (!story?.id || !currentUserId || !isSupabaseConfigured()) return;
    const supabase = createClient();

    if (story.user_id !== currentUserId) {
      if (!recordedViewsRef.current.has(story.id)) {
        recordedViewsRef.current.add(story.id);
        void recordStoryView(supabase, story.id, currentUserId);
      }
      setViewers([]);
      setShowViewers(false);
    } else {
      let cancelled = false;
      setLoadingViewers(true);
      void loadStoryViewers(supabase, story.id)
        .then((rows) => {
          if (!cancelled) setViewers(rows);
        })
        .finally(() => {
          if (!cancelled) setLoadingViewers(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [story?.id, story?.user_id, currentUserId]);

  const goNext = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }
    if (storyIndex < currentGroup.stories.length - 1) {
      setStoryIndex((s) => s + 1);
      setProgress(0);
      setShowComments(false);
      setShowViewers(false);
      return;
    }
    if (groupIndex < groups.length - 1) {
      setGroupIndex((g) => g + 1);
      setStoryIndex(0);
      setProgress(0);
      setShowComments(false);
      setShowViewers(false);
      return;
    }
    onClose();
  }, [currentGroup, storyIndex, groupIndex, groups.length, onClose]);

  const goPrev = useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex((s) => s - 1);
      setProgress(0);
      setShowComments(false);
      setShowViewers(false);
      return;
    }
    if (groupIndex > 0) {
      const prevGroup = groups[groupIndex - 1];
      setGroupIndex((g) => g - 1);
      setStoryIndex(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
      setShowComments(false);
      setShowViewers(false);
      return;
    }
    setProgress(0);
  }, [storyIndex, groupIndex, groups]);

  const isPaused =
    isHolding || inputFocused || showComments || showViewers || deleting || sending;

  useEffect(() => {
    if (!story || isPaused) return;
    const stepMs = 50;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / STORY_DURATION_MS) * 100;
        if (next >= 100) {
          window.clearInterval(timer);
          window.setTimeout(() => goNext(), 0);
          return 100;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [story?.id, isPaused, goNext, story]);

  if (!currentGroup || !story) return null;

  const canGoPrev = groupIndex > 0 || storyIndex > 0;
  const canGoNext =
    groupIndex < groups.length - 1 || storyIndex < currentGroup.stories.length - 1;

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
        {/* Segmented Progress Bars — scoped strictly to current user's stacked stories */}
        <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+14px)] z-30 flex gap-1">
          {currentGroup.stories.map((s, idx) => (
            <div
              key={s.id}
              className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
            >
              <div
                className="h-full bg-[#B6FF29] transition-[width] duration-75 ease-linear"
                style={{
                  width:
                    idx < storyIndex
                      ? "100%"
                      : idx === storyIndex
                      ? `${Math.min(100, progress)}%`
                      : "0%",
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+26px)] z-30 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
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

        {/* Story Image + Instagram-style tap zones & hold-to-pause */}
        <div
          className="relative flex flex-1 items-center justify-center bg-black select-none"
          onPointerDown={() => setIsHolding(true)}
          onPointerUp={() => setIsHolding(false)}
          onPointerCancel={() => setIsHolding(false)}
          onPointerLeave={() => setIsHolding(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={story.image_url}
            alt={`${story.username}'s story`}
            className="max-h-full w-full object-contain pointer-events-none"
          />

          {/* Tap zones: left 35% previous, right 65% next */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous story"
            className="absolute inset-y-0 left-0 z-20 w-[35%]"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next story"
            className="absolute inset-y-0 right-0 z-20 w-[65%]"
          />

          {canGoPrev && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Previous story button"
              className="pointer-events-auto absolute left-2 top-1/2 z-25 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white/80 hover:text-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {canGoNext && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Next story button"
              className="pointer-events-auto absolute right-2 top-1/2 z-25 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white/80 hover:text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Bottom Caption + Comments Drawer + Like/Reply Bar */}
        <div className="z-30 space-y-2.5 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pt-6 pb-[max(16px,calc(env(safe-area-inset-bottom)+4px))]">
          {story.caption && (
            <p className="text-xs leading-relaxed text-white">
              {story.caption}
            </p>
          )}

          {showViewers && currentUserId === story.user_id && (
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-2xl border border-white/15 bg-black/80 p-3 backdrop-blur-sm">
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="text-[11px] font-bold text-white">
                  Viewers ({viewers.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowViewers(false)}
                  aria-label="Close viewers"
                  className="text-white/70 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {loadingViewers ? (
                <p className="py-2 text-center text-[11px] text-white/60">
                  Loading viewers...
                </p>
              ) : viewers.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-white/60">
                  No one has viewed this story yet.
                </p>
              ) : (
                viewers.map((v) => (
                  <Link
                    key={v.viewer_id}
                    href={`/global/${v.viewer_id}?from=explore`}
                    onClick={onClose}
                    className="flex items-center justify-between gap-2.5 rounded-xl px-1.5 py-1 hover:bg-white/10"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {v.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={v.avatar_url}
                          alt={v.username}
                          className="h-7 w-7 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-[#B6FF29]">
                          <User className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <span className="truncate text-xs font-semibold text-white">
                        @{v.username}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] text-white/60">
                      {formatRelativeTime(v.viewed_at)}
                    </span>
                  </Link>
                ))
              )}
            </div>
          )}

          {showComments && (
            <div className="max-h-40 space-y-2 overflow-y-auto rounded-2xl border border-white/15 bg-black/65 p-3">
              {story.comments.length === 0 ? (
                <p className="text-center text-[11px] text-white/60">
                  No comments yet.
                </p>
              ) : (
                story.comments.map((c) => (
                  <div key={c.id} className="text-xs text-white">
                    <span className="mr-1.5 font-bold text-[#B6FF29]">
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
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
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

            {currentUserId === story.user_id && (
              <button
                type="button"
                onClick={() => {
                  setShowComments(false);
                  setShowViewers((v) => !v);
                }}
                aria-label="View story viewers"
                className={`flex h-10 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                  showViewers
                    ? "border-[#B6FF29] bg-[#B6FF29]/20 text-[#B6FF29]"
                    : "border-white/20 bg-white/10 text-white"
                }`}
              >
                <Eye className="h-4 w-4" />
                <span>{viewers.length}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowViewers(false);
                setShowComments((v) => !v);
              }}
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
