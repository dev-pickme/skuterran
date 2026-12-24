"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  CommentBottomSheet,
  type ReplyTarget,
} from "@/components/explore/CommentBottomSheet";
import { PostPhotoCarousel } from "@/components/explore/PostPhotoCarousel";
import { StoryViewerModal } from "@/components/explore/StoryViewerModal";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import {
  formatPostTimestamp,
  getNotificationsSeenMs,
  getPostImages,
  groupStoriesByUser,
  type ExploreCommentItem,
  type ExplorePostItem,
  type ExploreStoryCommentItem,
  type ExploreStoryGroup,
  type ExploreStoryItem,
} from "@/lib/explore-media";
import { setPendingFeedFiles } from "@/lib/pending-explore-upload";

interface RawPostRow {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  image_url: string;
  image_urls?: string[] | null;
  caption: string;
  location_name: string | null;
  created_at: string;
  updated_at: string;
}

interface RawStoryRow {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  image_url: string;
  caption: string;
  created_at: string;
  expires_at: string;
}

export default function ExplorePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [myUsername, setMyUsername] = useState<string>("Rider");
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
  const [posts, setPosts] = useState<ExplorePostItem[]>([]);
  const [stories, setStories] = useState<ExploreStoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasNotifications, setHasNotifications] = useState(false);

  // Modals & menus
  const [showCreateChooser, setShowCreateChooser] = useState(false);
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [deleteTargetPost, setDeleteTargetPost] =
    useState<ExplorePostItem | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentReplyTarget, setCommentReplyTarget] =
    useState<ReplyTarget | null>(null);
  const [expandedCaptions, setExpandedCaptions] = useState<Set<string>>(
    () => new Set()
  );
  const [storyViewerTarget, setStoryViewerTarget] = useState<{
    userId: string;
    storyIndex: number;
  } | null>(null);
  const [seenStoryIds, setSeenStoryIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = localStorage.getItem("skuterran_seen_stories");
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  });
  const handledDeepLinkRef = useRef(false);

  const markStorySeen = useCallback((storyId: string) => {
    setSeenStoryIds((prev) => {
      if (prev.has(storyId)) return prev;
      const next = new Set(prev);
      next.add(storyId);
      try {
        localStorage.setItem(
          "skuterran_seen_stories",
          JSON.stringify(Array.from(next).slice(-200))
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const loadExplore = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const userId = session?.user?.id ?? null;
      setCurrentUserId(userId);

      if (userId) {
        const { data: myProf } = await supabase
          .from("profiles")
          .select("username, avatar_url")
          .eq("id", userId)
          .maybeSingle();
        if (myProf?.username) setMyUsername(myProf.username);
        if (myProf?.avatar_url) setMyAvatarUrl(myProf.avatar_url);

        const [{ data: notifRows }, seenMs] = await Promise.all([
          supabase.rpc("get_explore_notifications"),
          getNotificationsSeenMs(supabase, userId),
        ]);
        const hasUnread =
          Array.isArray(notifRows) &&
          notifRows.some((row: { created_at?: string }) => {
            const ms = row.created_at ? Date.parse(row.created_at) : 0;
            return Number.isFinite(ms) && ms > seenMs;
          });
        setHasNotifications(hasUnread);
      }

      const [
        postsRes,
        likesRes,
        commentsRes,
        savesRes,
        storiesRes,
        storyLikesRes,
        storyCommentsRes,
      ] = await Promise.all([
        supabase
          .from("explore_posts")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
        supabase.from("explore_post_likes").select("post_id, user_id"),
        supabase
          .from("explore_post_comments")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(300),
        userId
          ? supabase
              .from("explore_post_saves")
              .select("post_id")
              .eq("user_id", userId)
          : Promise.resolve({ data: [] }),
        supabase
          .from("explore_stories")
          .select("*")
          .gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: false })
          .limit(120),
        supabase.from("explore_story_likes").select("story_id, user_id"),
        supabase
          .from("explore_story_comments")
          .select("*")
          .order("created_at", { ascending: true })
          .limit(200),
      ]);

      const likesByPost = new Map<string, Set<string>>();
      for (const row of (likesRes.data ?? []) as {
        post_id: string;
        user_id: string;
      }[]) {
        const set = likesByPost.get(row.post_id) ?? new Set<string>();
        set.add(row.user_id);
        likesByPost.set(row.post_id, set);
      }

      const commentsByPost = new Map<string, ExploreCommentItem[]>();
      for (const row of (commentsRes.data ?? []) as ExploreCommentItem[]) {
        const list = commentsByPost.get(row.post_id) ?? [];
        list.push(row);
        commentsByPost.set(row.post_id, list);
      }

      const savedPostIds = new Set<string>(
        ((savesRes.data ?? []) as { post_id: string }[]).map((r) => r.post_id)
      );

      const formattedPosts: ExplorePostItem[] = (
        (postsRes.data ?? []) as RawPostRow[]
      ).map((p) => {
        const likeUsers = likesByPost.get(p.id) ?? new Set<string>();
        return {
          ...p,
          image_urls: getPostImages(p),
          likes_count: likeUsers.size,
          liked_by_me: Boolean(userId && likeUsers.has(userId)),
          saved_by_me: savedPostIds.has(p.id),
          comments: commentsByPost.get(p.id) ?? [],
        };
      });

      const storyLikesMap = new Map<string, Set<string>>();
      for (const row of (storyLikesRes.data ?? []) as {
        story_id: string;
        user_id: string;
      }[]) {
        const set = storyLikesMap.get(row.story_id) ?? new Set<string>();
        set.add(row.user_id);
        storyLikesMap.set(row.story_id, set);
      }

      const storyCommentsMap = new Map<string, ExploreStoryCommentItem[]>();
      for (const row of (storyCommentsRes.data ??
        []) as ExploreStoryCommentItem[]) {
        const list = storyCommentsMap.get(row.story_id) ?? [];
        list.push(row);
        storyCommentsMap.set(row.story_id, list);
      }

      const formattedStories: ExploreStoryItem[] = (
        (storiesRes.data ?? []) as RawStoryRow[]
      ).map((s) => {
        const likeUsers = storyLikesMap.get(s.id) ?? new Set<string>();
        return {
          ...s,
          likes_count: likeUsers.size,
          liked_by_me: Boolean(userId && likeUsers.has(userId)),
          comments: storyCommentsMap.get(s.id) ?? [],
        };
      });

      setPosts(formattedPosts);
      setStories(formattedStories);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExplore();
  }, [loadExplore]);

  useEffect(() => {
    const clearBadge = () => setHasNotifications(false);
    window.addEventListener("skuterran-notifications-seen", clearBadge);
    return () => {
      window.removeEventListener("skuterran-notifications-seen", clearBadge);
    };
  }, []);

  const { myGroup, otherGroups, allGroups: orderedStoryGroups } = useMemo(
    () => groupStoriesByUser(stories, currentUserId),
    [stories, currentUserId]
  );

  // Focus post/comments or story once when opened from notifications or saved posts
  useEffect(() => {
    if (loading || handledDeepLinkRef.current || typeof window === "undefined") return;
    handledDeepLinkRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const postParam =
      params.get("post") ||
      (window.location.hash.startsWith("#post-")
        ? window.location.hash.slice("#post-".length)
        : null);
    const wantsComments = params.get("comments") === "1";
    const storyParam = params.get("story");

    if (postParam) {
      const targetPost = posts.find((p) => p.id === postParam);
      if (targetPost) {
        setTimeout(() => {
          document
            .getElementById(`post-${postParam}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
        if (wantsComments) {
          setCommentPostId(postParam);
        }
      }
    } else if (storyParam) {
      for (const group of orderedStoryGroups) {
        const sIdx = group.stories.findIndex((s) => s.id === storyParam);
        if (sIdx >= 0) {
          setStoryViewerTarget({ userId: group.user_id, storyIndex: sIdx });
          break;
        }
      }
    }
  }, [loading, posts, orderedStoryGroups]);

  const handleToggleLike = async (post: ExplorePostItem) => {
    if (!currentUserId) return;
    const supabase = createClient();
    const nextLiked = !post.liked_by_me;

    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, p.likes_count + (nextLiked ? 1 : -1)),
            }
          : p
      )
    );

    if (nextLiked) {
      const { error } = await supabase
        .from("explore_post_likes")
        .insert({ post_id: post.id, user_id: currentUserId });
      if (error) {
        showToast(error.message, "error");
        void loadExplore();
      }
    } else {
      const { error } = await supabase
        .from("explore_post_likes")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", currentUserId);
      if (error) {
        showToast(error.message, "error");
        void loadExplore();
      }
    }
  };

  const handleToggleSave = async (post: ExplorePostItem) => {
    if (!currentUserId) return;
    const supabase = createClient();
    const nextSaved = !post.saved_by_me;

    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, saved_by_me: nextSaved } : p))
    );

    if (nextSaved) {
      const { error } = await supabase
        .from("explore_post_saves")
        .insert({ post_id: post.id, user_id: currentUserId });
      if (error) {
        showToast(error.message, "error");
        void loadExplore();
        return;
      }
      showToast("Saved to Saved Posts.", "success");
    } else {
      const { error } = await supabase
        .from("explore_post_saves")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", currentUserId);
      if (error) {
        showToast(error.message, "error");
        void loadExplore();
        return;
      }
      showToast("Removed from Saved Posts.", "info");
    }
  };

  const handleSharePost = async (post: ExplorePostItem) => {
    const shareUrl = `${window.location.origin}/explore?post=${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `@${post.username} on SKUTERRAN`,
          text: post.caption || "Check out this ride on SKUTERRAN Explore!",
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      showToast("Post link copied.", "success");
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        showToast("Could not share post link.", "error");
      }
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!deleteTargetPost || !currentUserId || deletingPost) return;
    setDeletingPost(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("explore_posts")
        .delete()
        .eq("id", deleteTargetPost.id)
        .eq("user_id", currentUserId);
      if (error) {
        showToast(error.message, "error");
        return;
      }
      setPosts((prev) => prev.filter((p) => p.id !== deleteTargetPost.id));
      setDeleteTargetPost(null);
      showToast("Post deleted.", "success");
    } finally {
      setDeletingPost(false);
    }
  };

  const handleAddComment = async (
    postId: string,
    body: string,
    parentId?: string | null
  ) => {
    if (!currentUserId) return false;
    const supabase = createClient();
    const payload: {
      post_id: string;
      user_id: string;
      username: string;
      avatar_url: string | null;
      body: string;
      parent_id?: string | null;
    } = {
      post_id: postId,
      user_id: currentUserId,
      username: myUsername,
      avatar_url: myAvatarUrl,
      body,
    };
    if (parentId) {
      payload.parent_id = parentId;
    }
    const { data, error } = await supabase
      .from("explore_post_comments")
      .insert(payload)
      .select("*")
      .single();
    if (error || !data) {
      showToast(error?.message || "Failed to add comment.", "error");
      return false;
    }
    const created = data as ExploreCommentItem;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, comments: [created, ...p.comments] } : p
      )
    );
    return true;
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!currentUserId) return;
    const { error } = await createClient()
      .from("explore_post_comments")
      .delete()
      .eq("id", commentId)
      .eq("user_id", currentUserId);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: p.comments.filter(
                (c) => c.id !== commentId && c.parent_id !== commentId
              ),
            }
          : p
      )
    );
  };

  const handleToggleStoryLike = async (story: ExploreStoryItem) => {
    if (!currentUserId) return;
    const supabase = createClient();
    const nextLiked = !story.liked_by_me;
    setStories((prev) =>
      prev.map((s) =>
        s.id === story.id
          ? {
              ...s,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, s.likes_count + (nextLiked ? 1 : -1)),
            }
          : s
      )
    );
    if (nextLiked) {
      await supabase
        .from("explore_story_likes")
        .insert({ story_id: story.id, user_id: currentUserId });
    } else {
      await supabase
        .from("explore_story_likes")
        .delete()
        .eq("story_id", story.id)
        .eq("user_id", currentUserId);
    }
  };

  const handleAddStoryComment = async (storyId: string, body: string) => {
    if (!currentUserId) return false;
    const { data, error } = await createClient()
      .from("explore_story_comments")
      .insert({
        story_id: storyId,
        user_id: currentUserId,
        username: myUsername,
        avatar_url: myAvatarUrl,
        body,
      })
      .select("*")
      .single();
    if (error || !data) {
      showToast(error?.message || "Failed to comment on story.", "error");
      return false;
    }
    const created = data as ExploreStoryCommentItem;
    setStories((prev) =>
      prev.map((s) =>
        s.id === storyId ? { ...s, comments: [...s.comments, created] } : s
      )
    );
    return true;
  };

  const handleDeleteStory = async (storyId: string) => {
    if (!currentUserId) return;
    const { error } = await createClient()
      .from("explore_stories")
      .delete()
      .eq("id", storyId)
      .eq("user_id", currentUserId);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setStories((prev) => prev.filter((s) => s.id !== storyId));
    showToast("Story deleted.", "success");
  };

  const openStoryGroup = useCallback(
    (group: ExploreStoryGroup) => {
      const firstUnseenIdx = group.stories.findIndex(
        (s) => !seenStoryIds.has(s.id)
      );
      setStoryViewerTarget({
        userId: group.user_id,
        storyIndex: firstUnseenIdx >= 0 ? firstUnseenIdx : 0,
      });
    },
    [seenStoryIds]
  );

  const activeStoryGroup = useMemo(() => {
    if (!storyViewerTarget) return null;
    return (
      orderedStoryGroups.find((g) => g.user_id === storyViewerTarget.userId) ??
      null
    );
  }, [orderedStoryGroups, storyViewerTarget]);

  const myHasUnseen = Boolean(
    myGroup && myGroup.stories.some((s) => !seenStoryIds.has(s.id))
  );
  const activeCommentPost = posts.find((p) => p.id === commentPostId) ?? null;

  return (
    <AppShell surface="white">
      <div
        className="space-y-4 bg-[#FFFFFF]"
        onClick={() => {
          if (openMenuPostId) setOpenMenuPostId(null);
          if (showCreateChooser) setShowCreateChooser(false);
        }}
      >
        {/* Top Sticky Header: + tooltip chooser on top-left, Explore centered, Love notifications on top-right */}
        <header className="page-header-surface flex items-center justify-between gap-2">
          <div
            className="relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowCreateChooser((v) => !v)}
              aria-label="Create post or story"
              aria-expanded={showCreateChooser}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7] hover:text-[#37BD6B]"
            >
              <Plus className="h-6 w-6" />
            </button>

            {showCreateChooser && (
              <div className="absolute left-0 top-12 z-40 w-40 rounded-2xl border border-[#E0E5E9] bg-[#FFFFFF] p-1.5 shadow-xl">
                <div className="absolute -top-1.5 left-4 h-3 w-3 rotate-45 border-l border-t border-[#E0E5E9] bg-[#FFFFFF]" />
                <label className="relative flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7]">
                  <ImagePlus className="h-4 w-4 text-[#37BD6B]" />
                  <span>Feed</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []).filter(
                        (f) => !f.type || f.type.startsWith("image/")
                      );
                      e.target.value = "";
                      setShowCreateChooser(false);
                      if (files.length === 0) return;
                      setPendingFeedFiles(files);
                      router.push("/explore/create?type=feed");
                    }}
                    className="hidden"
                  />
                </label>
                <Link
                  href="/explore/story"
                  onClick={() => setShowCreateChooser(false)}
                  className="relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7]"
                >
                  <Sparkles className="h-4 w-4 text-[#37BD6B]" />
                  <span>Story</span>
                </Link>
              </div>
            )}
          </div>

          <h1 className="page-title text-[#1C1C1E]">Explore</h1>

          <Link
            href="/explore/notifications"
            aria-label="Activity notifications"
            className="relative flex h-11 w-11 items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7] hover:text-[#37BD6B]"
          >
            <Heart className="h-5 w-5" />
            {hasNotifications && (
              <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#F06464]" />
            )}
          </Link>
        </header>

        {/* Stories Strip */}
        <section
          aria-label="Stories"
          className="flex items-start gap-3 overflow-x-auto pb-2 no-scrollbar"
        >
          {/* Your Story Slot — stacks all active stories from current user into 1 bubble */}
          <div className="flex w-16 shrink-0 flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (myGroup) {
                  openStoryGroup(myGroup);
                } else {
                  router.push("/explore/story");
                }
              }}
              className={`relative flex h-16 w-16 items-center justify-center rounded-full p-0.5 ${
                myGroup
                  ? myHasUnseen
                    ? "bg-gradient-to-tr from-[#37BD6B] to-[#B6FF29]"
                    : "bg-[#D0D6DD]"
                  : "border-2 border-dashed border-[#D0D6DD]"
              }`}
            >
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-[#FFFFFF] bg-[#E7EAEE]">
                {myAvatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={myAvatarUrl}
                    alt="Your Story"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-6 w-6 text-[#37BD6B]" />
                )}
              </div>
              <Link
                href="/explore/story"
                onClick={(e) => e.stopPropagation()}
                aria-label="Add story"
                className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#FFFFFF] bg-[#37BD6B] text-white"
              >
                <Plus className="h-3 w-3" />
              </Link>
            </button>
            <span className="w-full truncate text-center text-[11px] font-medium text-[#1C1C1E]">
              Your Story
            </span>
          </div>

          {/* Other Users' Active Stories — strictly 1 stacked bubble per user */}
          {otherGroups.map((group) => {
            const hasUnseen = group.stories.some((s) => !seenStoryIds.has(s.id));
            return (
              <button
                key={group.user_id}
                type="button"
                onClick={() => openStoryGroup(group)}
                className="flex w-16 shrink-0 flex-col items-center gap-1.5"
              >
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-full p-0.5 ${
                    hasUnseen
                      ? "bg-gradient-to-tr from-[#37BD6B] to-[#B6FF29]"
                      : "bg-[#D0D6DD]"
                  }`}
                >
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-[#FFFFFF] bg-[#E7EAEE]">
                    {group.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={group.avatar_url}
                        alt={group.username}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="h-6 w-6 text-[#37BD6B]" />
                    )}
                  </div>
                </div>
                <span className="w-full truncate text-center text-[11px] font-medium text-[#1C1C1E]">
                  @{group.username}
                </span>
              </button>
            );
          })}
        </section>

        {/* Feed Posts (full-width edge-to-edge, no left/right margins) */}
        {loading ? (
          <div className="-mx-[24px] divide-y divide-[#E0E5E9] bg-[#FFFFFF]">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-96 animate-pulse bg-[#F3F5F7]"
              />
            ))}
          </div>
        ) : posts.length === 0 ? null : (
          <div className="-mx-[24px] divide-y divide-[#E0E5E9] border-t border-[#E0E5E9] bg-[#FFFFFF]">
            {posts.map((post) => {
              const isOwner = currentUserId === post.user_id;
              const topLevelComments = post.comments.filter((c) => !c.parent_id);
              const previewComments = (
                topLevelComments.length > 0 ? topLevelComments : post.comments
              ).slice(0, 3);
              const menuOpen = openMenuPostId === post.id;
              const isCaptionExpanded = expandedCaptions.has(post.id);
              const isLongCaption = post.caption.length > 90;

              return (
                <article
                  key={post.id}
                  id={`post-${post.id}`}
                  className="bg-[#FFFFFF]"
                >
                  {/* Post Header */}
                  <div className="relative flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <Link
                      href={`/global/${post.user_id}?from=explore`}
                      className="flex min-w-0 items-center gap-2.5"
                    >
                      {post.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={post.avatar_url}
                          alt={post.username}
                          className="h-8 w-8 shrink-0 rounded-full border border-[#E0E5E9] object-cover"
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E0E5E9] bg-[#E7EAEE] text-[#37BD6B]">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-[#1C1C1E]">
                          {post.username}
                        </p>
                        {post.location_name && (
                          <p className="inline-flex max-w-full items-center gap-0.5 truncate text-[11px] text-[#768190]">
                            <MapPin className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{post.location_name}</span>
                          </p>
                        )}
                      </div>
                    </Link>

                    {isOwner && (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuPostId(menuOpen ? null : post.id);
                          }}
                          aria-label="Post options"
                          className="flex h-9 w-9 items-center justify-center rounded-full text-[#1C1C1E] hover:bg-[#F3F5F7]"
                        >
                          <MoreHorizontal className="h-5 w-5" />
                        </button>

                        {menuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-10 z-20 w-36 overflow-hidden rounded-xl border border-[#E0E5E9] bg-[#FFFFFF] shadow-xl"
                          >
                            <Link
                              href={`/explore/edit/${post.id}`}
                              className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#1C1C1E] hover:bg-[#F3F5F7]"
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#37BD6B]" />
                              <span>Edit</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuPostId(null);
                                setDeleteTargetPost(post);
                              }}
                              className="flex w-full items-center gap-2 border-t border-[#E0E5E9] px-3.5 py-2.5 text-xs font-semibold text-[#F06464] hover:bg-[#F06464]/5"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Post Photos (edge-to-edge full width) */}
                  <PostPhotoCarousel
                    images={getPostImages(post)}
                    alt={post.caption || `Post by ${post.username}`}
                    onDoubleClick={() => {
                      if (!post.liked_by_me) void handleToggleLike(post);
                    }}
                  />

                  {/* Actions Row: Love, Comment, Share & Save */}
                  <div className="space-y-1.5 px-3.5 pt-2.5 pb-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => void handleToggleLike(post)}
                          aria-label={post.liked_by_me ? "Unlike" : "Like"}
                          className={`flex items-center gap-1.5 transition-colors ${
                            post.liked_by_me
                              ? "text-[#F06464]"
                              : "text-[#1C1C1E] hover:text-[#F06464]"
                          }`}
                        >
                          <Heart
                            className={`h-6 w-6 ${
                              post.liked_by_me ? "fill-current" : ""
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCommentReplyTarget(null);
                            setCommentPostId(post.id);
                          }}
                          aria-label="Comments"
                          className="flex items-center gap-1.5 text-[#1C1C1E] hover:text-[#37BD6B]"
                        >
                          <MessageCircle className="h-6 w-6" />
                          {post.comments.length > 0 && (
                            <span className="text-[13px] font-semibold tabular-nums">
                              {post.comments.length}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSharePost(post)}
                          aria-label="Share post"
                          className="flex items-center gap-1 text-[#1C1C1E] hover:text-[#37BD6B]"
                        >
                          <Share2 className="h-6 w-6" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleSave(post)}
                        aria-label={post.saved_by_me ? "Unsave post" : "Save post"}
                        className={`transition-colors ${
                          post.saved_by_me
                            ? "text-[#37BD6B]"
                            : "text-[#1C1C1E] hover:text-[#37BD6B]"
                        }`}
                      >
                        <Bookmark
                          className={`h-6 w-6 ${
                            post.saved_by_me ? "fill-current" : ""
                          }`}
                        />
                      </button>
                    </div>

                    {/* Likes count */}
                    <p className="text-[13px] font-bold text-[#1C1C1E]">
                      {post.likes_count}{" "}
                      {post.likes_count === 1 ? "like" : "likes"}
                    </p>

                    {/* Caption */}
                    {post.caption && (
                      <p className="text-[13px] leading-snug text-[#1C1C1E]">
                        <span className="mr-1.5 font-bold">{post.username}</span>
                        <span className="whitespace-pre-wrap break-words">
                          {isLongCaption && !isCaptionExpanded
                            ? `${post.caption.slice(0, 90)}...`
                            : post.caption}
                        </span>
                        {isLongCaption && !isCaptionExpanded && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCaptions((prev) => {
                                const next = new Set(prev);
                                next.add(post.id);
                                return next;
                              })
                            }
                            className="ml-1 font-normal text-[#768190]"
                          >
                            more
                          </button>
                        )}
                      </p>
                    )}

                    {/* Comments Preview: 3 latest or "Add 1st comment", tap Reply or comment to open sheet */}
                    {post.comments.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCommentReplyTarget(null);
                          setCommentPostId(post.id);
                        }}
                        className="block text-xs font-normal text-[#768190] hover:text-[#37BD6B]"
                      >
                        Add 1st comment
                      </button>
                    ) : (
                      <div className="space-y-1 pt-0.5">
                        {post.comments.length > 3 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCommentReplyTarget(null);
                              setCommentPostId(post.id);
                            }}
                            className="block text-xs font-normal text-[#768190] hover:text-[#1C1C1E]"
                          >
                            View all {post.comments.length} comments
                          </button>
                        )}
                        {previewComments.map((c) => {
                          const replyCount = post.comments.filter(
                            (r) => r.parent_id === c.id
                          ).length;
                          return (
                            <div
                              key={c.id}
                              className="flex items-baseline justify-between gap-2 text-xs leading-snug text-[#1C1C1E]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setCommentReplyTarget({
                                    parentId: c.parent_id || c.id,
                                    username: c.username,
                                  });
                                  setCommentPostId(post.id);
                                }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className="mr-1.5 font-bold">
                                  {c.username}
                                </span>
                                <span className="break-words">{c.body}</span>
                                {replyCount > 0 && (
                                  <span className="ml-1.5 text-[11px] text-[#768190]">
                                    · {replyCount}{" "}
                                    {replyCount === 1 ? "reply" : "replies"}
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCommentReplyTarget({
                                    parentId: c.parent_id || c.id,
                                    username: c.username,
                                  });
                                  setCommentPostId(post.id);
                                }}
                                className="shrink-0 text-[11px] font-semibold text-[#768190] hover:text-[#37BD6B]"
                              >
                                Reply
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Post Timestamp */}
                    <p className="pt-0.5 text-[11px] text-[#768190]">
                      {formatPostTimestamp(post.created_at)}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Post Confirmation Popup */}
      {deleteTargetPost && (
        <div className="fixed inset-0 z-[1350] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#1C1C1E]">Delete Post?</h3>
            <p className="text-xs leading-relaxed text-[#768190]">
              This action cannot be undone. Your post, likes, and comments will
              be permanently removed.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deletingPost}
                onClick={() => setDeleteTargetPost(null)}
                className="min-h-[42px] rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] text-xs font-semibold text-[#1C1C1E]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingPost}
                onClick={() => void handleConfirmDeletePost()}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#F06464] text-xs font-bold text-white"
              >
                {deletingPost && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comment Bottom Sheet */}
      {activeCommentPost && (
        <CommentBottomSheet
          postTitle={`@${activeCommentPost.username}`}
          comments={activeCommentPost.comments}
          currentUserId={currentUserId}
          initialReplyTarget={commentReplyTarget}
          onAddComment={(text, parentId) =>
            handleAddComment(activeCommentPost.id, text, parentId)
          }
          onDeleteComment={(cid) =>
            handleDeleteComment(activeCommentPost.id, cid)
          }
          onClose={() => {
            setCommentPostId(null);
            setCommentReplyTarget(null);
          }}
        />
      )}

      {/* Story Viewer — strictly isolated to the selected user's story stack */}
      {storyViewerTarget !== null && activeStoryGroup && (
        <StoryViewerModal
          key={activeStoryGroup.user_id}
          groups={[activeStoryGroup]}
          initialGroupIndex={0}
          initialStoryIndex={storyViewerTarget.storyIndex}
          currentUserId={currentUserId}
          onToggleLike={handleToggleStoryLike}
          onAddComment={handleAddStoryComment}
          onDeleteStory={handleDeleteStory}
          onStoryViewed={markStorySeen}
          onClose={() => setStoryViewerTarget(null)}
        />
      )}
    </AppShell>
  );
}
