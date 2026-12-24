"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CommentBottomSheet } from "@/components/explore/CommentBottomSheet";
import { StoryViewerModal } from "@/components/explore/StoryViewerModal";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import {
  formatRelativeTime,
  type ExploreCommentItem,
  type ExplorePostItem,
  type ExploreStoryCommentItem,
  type ExploreStoryItem,
} from "@/lib/explore-media";

interface RawPostRow {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  image_url: string;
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
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);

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

        const { data: notifRows } = await supabase.rpc(
          "get_explore_notifications"
        );
        if (Array.isArray(notifRows) && notifRows.length > 0) {
          setHasNotifications(true);
        }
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
          .limit(40),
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

  const handleAddComment = async (postId: string, body: string) => {
    if (!currentUserId) return false;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("explore_post_comments")
      .insert({
        post_id: postId,
        user_id: currentUserId,
        username: myUsername,
        avatar_url: myAvatarUrl,
        body,
      })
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
          ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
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

  const myFirstStoryIdx = stories.findIndex((s) => s.user_id === currentUserId);
  const activeCommentPost = posts.find((p) => p.id === commentPostId) ?? null;

  return (
    <AppShell>
      <div
        className="space-y-4"
        onClick={() => {
          if (openMenuPostId) setOpenMenuPostId(null);
        }}
      >
        {/* Top Sticky Header: + on top-left, Explore centered, Love notifications */}
        <header className="page-header-surface flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowCreateChooser(true)}
              aria-label="Create post or story"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#F3F5F7] hover:text-[#37BD6B]"
            >
              <Plus className="h-6 w-6" />
            </button>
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
          </div>

          <h1 className="page-title text-[#1C1C1E]">Explore</h1>

          <div className="w-[88px]" aria-hidden="true" />
        </header>

        {/* Stories Strip */}
        <section
          aria-label="Stories"
          className="flex items-start gap-3 overflow-x-auto pb-2 no-scrollbar"
        >
          {/* Your Story Slot */}
          <div className="flex w-16 shrink-0 flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (myFirstStoryIdx >= 0) {
                  setStoryViewerIndex(myFirstStoryIdx);
                } else {
                  setShowCreateChooser(true);
                }
              }}
              className={`relative flex h-16 w-16 items-center justify-center rounded-full p-0.5 ${
                myFirstStoryIdx >= 0
                  ? "bg-gradient-to-tr from-[#37BD6B] to-[#B6FF29]"
                  : "border-2 border-dashed border-[#D0D6DD]"
              }`}
            >
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-[#FAFAFA] bg-[#E7EAEE]">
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
                href="/explore/create?type=story"
                onClick={(e) => e.stopPropagation()}
                aria-label="Add story"
                className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#F3F5F7] bg-[#37BD6B] text-white"
              >
                <Plus className="h-3 w-3" />
              </Link>
            </button>
            <span className="w-full truncate text-center text-[11px] font-medium text-[#1C1C1E]">
              Your Story
            </span>
          </div>

          {/* Active Stories */}
          {stories.map((story, idx) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setStoryViewerIndex(idx)}
              className="flex w-16 shrink-0 flex-col items-center gap-1.5"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-tr from-[#37BD6B] to-[#B6FF29] p-0.5">
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-[#FAFAFA] bg-[#E7EAEE]">
                  {story.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={story.avatar_url}
                      alt={story.username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-6 w-6 text-[#37BD6B]" />
                  )}
                </div>
              </div>
              <span className="w-full truncate text-center text-[11px] font-medium text-[#1C1C1E]">
                @{story.username}
              </span>
            </button>
          ))}
        </section>

        {/* Feed Posts */}
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-96 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
              />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E0E5E9] bg-[#FAFAFA] p-8 text-center space-y-3">
            <ImagePlus className="mx-auto h-8 w-8 text-[#37BD6B]" />
            <div>
              <p className="text-sm font-bold text-[#1C1C1E]">No posts yet</p>
              <p className="mt-1 text-xs text-[#768190]">
                Tap the + button at the top left to share your first scooter
                ride photo.
              </p>
            </div>
            <Link
              href="/explore/create?type=feed"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] px-4 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Create Post</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {posts.map((post) => {
              const isOwner = currentUserId === post.user_id;
              const previewComments = post.comments.slice(0, 3);
              const menuOpen = openMenuPostId === post.id;

              return (
                <article
                  key={post.id}
                  id={`post-${post.id}`}
                  className="overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]"
                >
                  {/* Post Header */}
                  <div className="relative flex items-center justify-between gap-3 px-3.5 py-3">
                    <Link
                      href={`/global/${post.user_id}`}
                      className="flex min-w-0 items-center gap-2.5"
                    >
                      {post.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={post.avatar_url}
                          alt={post.username}
                          className="h-9 w-9 shrink-0 rounded-full border border-[#37BD6B] object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#37BD6B] bg-[#E7EAEE] text-[#37BD6B]">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#1C1C1E]">
                          @{post.username}
                        </p>
                        <p className="truncate text-[11px] text-[#768190]">
                          {post.location_name ? (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="h-2.5 w-2.5" />
                              {post.location_name} •{" "}
                            </span>
                          ) : null}
                          {formatRelativeTime(post.created_at)}
                        </p>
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
                          className="flex h-9 w-9 items-center justify-center rounded-full text-[#768190] hover:bg-[#E7EAEE] hover:text-[#1C1C1E]"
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

                  {/* Post Photo */}
                  <div
                    onDoubleClick={() => {
                      if (!post.liked_by_me) void handleToggleLike(post);
                    }}
                    className="relative w-full bg-[#E7EAEE]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.image_url}
                      alt={post.caption || `Post by ${post.username}`}
                      className="max-h-[440px] w-full object-cover"
                    />
                  </div>

                  {/* Actions Row: Love, Comment, Share & Save */}
                  <div className="px-3.5 pt-3 pb-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleLike(post)}
                          aria-label={post.liked_by_me ? "Unlike" : "Like"}
                          className={`flex items-center gap-1 transition-colors ${
                            post.liked_by_me
                              ? "text-[#F06464]"
                              : "text-[#1C1C1E] hover:text-[#F06464]"
                          }`}
                        >
                          <Heart
                            className={`h-5 w-5 ${
                              post.liked_by_me ? "fill-current" : ""
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => setCommentPostId(post.id)}
                          aria-label="Comments"
                          className="flex items-center gap-1 text-[#1C1C1E] hover:text-[#37BD6B]"
                        >
                          <MessageCircle className="h-5 w-5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSharePost(post)}
                          aria-label="Share post"
                          className="flex items-center gap-1 text-[#1C1C1E] hover:text-[#37BD6B]"
                        >
                          <Share2 className="h-5 w-5" />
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
                          className={`h-5 w-5 ${
                            post.saved_by_me ? "fill-current" : ""
                          }`}
                        />
                      </button>
                    </div>

                    {/* Likes count */}
                    <p className="text-xs font-bold text-[#1C1C1E]">
                      {post.likes_count}{" "}
                      {post.likes_count === 1 ? "like" : "likes"}
                    </p>

                    {/* Caption */}
                    {post.caption && (
                      <p className="text-xs leading-relaxed text-[#1C1C1E]">
                        <span className="mr-1.5 font-bold">@{post.username}</span>
                        <span className="whitespace-pre-wrap break-words">
                          {post.caption}
                        </span>
                      </p>
                    )}

                    {/* Comments Preview: 3 latest or "Add 1st comment" */}
                    {post.comments.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setCommentPostId(post.id)}
                        className="text-xs font-medium text-[#768190] hover:text-[#37BD6B]"
                      >
                        Add 1st comment
                      </button>
                    ) : (
                      <div className="space-y-1 pt-0.5">
                        {post.comments.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setCommentPostId(post.id)}
                            className="text-xs font-medium text-[#768190] hover:text-[#1C1C1E]"
                          >
                            View all {post.comments.length} comments
                          </button>
                        )}
                        {previewComments.map((c) => (
                          <p
                            key={c.id}
                            className="text-xs leading-snug text-[#1C1C1E]"
                          >
                            <span className="mr-1.5 font-bold">
                              @{c.username}
                            </span>
                            <span className="break-words">{c.body}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Chooser Modal (Feed vs Story) */}
      {showCreateChooser && (
        <div
          className="fixed inset-0 z-[1300] flex items-end sm:items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowCreateChooser(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-[#E0E5E9] bg-[#FAFAFA] p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1C1C1E]">
                Create on Explore
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateChooser(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#768190] hover:bg-[#E7EAEE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#768190]">
              Choose what you want to share (photos only in Phase 1).
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Link
                href="/explore/create?type=feed"
                onClick={() => setShowCreateChooser(false)}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E0E5E9] bg-[#FFFFFF] p-4 text-center transition-colors hover:border-[#37BD6B]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#37BD6B]/15 text-[#37BD6B]">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <span className="text-xs font-bold text-[#1C1C1E]">
                  Feed Post
                </span>
              </Link>

              <Link
                href="/explore/create?type=story"
                onClick={() => setShowCreateChooser(false)}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E0E5E9] bg-[#FFFFFF] p-4 text-center transition-colors hover:border-[#37BD6B]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#37BD6B]/15 text-[#37BD6B]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <span className="text-xs font-bold text-[#1C1C1E]">Story</span>
              </Link>
            </div>
          </div>
        </div>
      )}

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
          onAddComment={(text) => handleAddComment(activeCommentPost.id, text)}
          onDeleteComment={(cid) =>
            handleDeleteComment(activeCommentPost.id, cid)
          }
          onClose={() => setCommentPostId(null)}
        />
      )}

      {/* Story Viewer */}
      {storyViewerIndex !== null && (
        <StoryViewerModal
          stories={stories}
          initialIndex={storyViewerIndex}
          currentUserId={currentUserId}
          onToggleLike={handleToggleStoryLike}
          onAddComment={handleAddStoryComment}
          onDeleteStory={handleDeleteStory}
          onClose={() => setStoryViewerIndex(null)}
        />
      )}
    </AppShell>
  );
}
