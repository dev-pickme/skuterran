import { createClient } from "@/lib/supabase/client";

export interface ExploreCommentItem {
  id: string;
  post_id: string;
  parent_id?: string | null;
  user_id: string;
  username: string;
  avatar_url: string | null;
  body: string;
  created_at: string;
}

export interface ExplorePostItem {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  image_url: string;
  image_urls?: string[];
  caption: string;
  location_name: string | null;
  created_at: string;
  updated_at: string;
  likes_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  comments: ExploreCommentItem[];
}

export function getPostImages(post: {
  image_url?: string | null;
  image_urls?: string[] | null;
}): string[] {
  if (Array.isArray(post.image_urls) && post.image_urls.length > 0) {
    return post.image_urls.filter((u): u is string => Boolean(u));
  }
  return post.image_url ? [post.image_url] : [];
}

export interface ExploreStoryCommentItem {
  id: string;
  story_id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  body: string;
  created_at: string;
}

export interface ExploreStoryItem {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  image_url: string;
  caption: string;
  created_at: string;
  expires_at: string;
  likes_count: number;
  liked_by_me: boolean;
  comments: ExploreStoryCommentItem[];
}

export interface ExploreStoryGroup {
  user_id: string;
  username: string;
  avatar_url: string | null;
  stories: ExploreStoryItem[];
  latest_at: string;
}

export function groupStoriesByUser(
  stories: ExploreStoryItem[],
  currentUserId: string | null
): {
  myGroup: ExploreStoryGroup | null;
  otherGroups: ExploreStoryGroup[];
  allGroups: ExploreStoryGroup[];
} {
  const byUser = new Map<string, ExploreStoryItem[]>();
  for (const story of stories) {
    const list = byUser.get(story.user_id) ?? [];
    list.push(story);
    byUser.set(story.user_id, list);
  }

  let myGroup: ExploreStoryGroup | null = null;
  const otherGroups: ExploreStoryGroup[] = [];

  for (const [userId, items] of byUser.entries()) {
    // Chronological inside each user's stack (oldest -> newest like Instagram)
    const sorted = items
      .slice()
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    const latest = sorted[sorted.length - 1];
    const group: ExploreStoryGroup = {
      user_id: userId,
      username: latest.username,
      avatar_url: latest.avatar_url,
      stories: sorted,
      latest_at: latest.created_at,
    };
    if (currentUserId && userId === currentUserId) {
      myGroup = group;
    } else {
      otherGroups.push(group);
    }
  }

  otherGroups.sort(
    (a, b) => new Date(b.latest_at).getTime() - new Date(a.latest_at).getTime()
  );

  const allGroups = myGroup ? [myGroup, ...otherGroups] : otherGroups;
  return { myGroup, otherGroups, allGroups };
}

export interface PublicProfileSummary {
  id: string;
  username: string;
  avatar_url: string | null;
}

export async function fetchPublicProfilesMap(
  supabase: ReturnType<typeof createClient>,
  userIds: string[]
): Promise<Map<string, PublicProfileSummary>> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean))).slice(0, 80);
  const map = new Map<string, PublicProfileSummary>();
  if (uniqueIds.length === 0) return map;

  try {
    const { data, error } = await supabase.rpc("get_public_profiles", {
      p_user_ids: uniqueIds,
    });
    if (!error && Array.isArray(data)) {
      for (const row of data as PublicProfileSummary[]) {
        if (row?.id) {
          map.set(row.id, {
            id: row.id,
            username: row.username?.trim() || "Rider",
            avatar_url: row.avatar_url || null,
          });
        }
      }
      return map;
    }
  } catch {
    // Fallback below if migration 0028 hasn't been applied yet
  }

  try {
    const results = await Promise.all(
      uniqueIds.slice(0, 20).map((uid) =>
        supabase.rpc("get_rider_profile", { target_user_id: uid })
      )
    );
    for (const res of results) {
      const row = Array.isArray(res.data)
        ? (res.data[0] as PublicProfileSummary | undefined)
        : undefined;
      if (row?.id) {
        map.set(row.id, {
          id: row.id,
          username: row.username?.trim() || "Rider",
          avatar_url: row.avatar_url || null,
        });
      }
    }
  } catch {
    // Keep existing denormalized avatars if RPC lookup is unavailable
  }

  return map;
}

export async function syncUserAvatarToSocialTables(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  avatarUrl: string
): Promise<void> {
  await Promise.allSettled([
    supabase
      .from("explore_posts")
      .update({ avatar_url: avatarUrl })
      .eq("user_id", userId),
    supabase
      .from("explore_stories")
      .update({ avatar_url: avatarUrl })
      .eq("user_id", userId),
    supabase
      .from("explore_post_comments")
      .update({ avatar_url: avatarUrl })
      .eq("user_id", userId),
    supabase
      .from("explore_story_comments")
      .update({ avatar_url: avatarUrl })
      .eq("user_id", userId),
  ]);
}

export async function loadUserActiveStoryGroup(
  supabase: ReturnType<typeof createClient>,
  targetUserId: string,
  viewerUserId: string | null
): Promise<ExploreStoryGroup | null> {
  try {
    const { data: rows, error } = await supabase
      .from("explore_stories")
      .select("*")
      .eq("user_id", targetUserId)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true })
      .limit(40);

    if (error || !rows || rows.length === 0) return null;

    const storyIds = rows.map((r) => r.id as string);
    const commenterIds = [] as string[];
    const [likesRes, commentsRes] = await Promise.all([
      supabase
        .from("explore_story_likes")
        .select("story_id, user_id")
        .in("story_id", storyIds),
      supabase
        .from("explore_story_comments")
        .select("*")
        .in("story_id", storyIds)
        .order("created_at", { ascending: true }),
    ]);

    for (const row of (commentsRes.data ?? []) as ExploreStoryCommentItem[]) {
      if (row.user_id) commenterIds.push(row.user_id);
    }
    const profileMap = await fetchPublicProfilesMap(supabase, [
      targetUserId,
      ...commenterIds,
    ]);

    const likesMap = new Map<string, Set<string>>();
    for (const row of (likesRes.data ?? []) as {
      story_id: string;
      user_id: string;
    }[]) {
      const set = likesMap.get(row.story_id) ?? new Set<string>();
      set.add(row.user_id);
      likesMap.set(row.story_id, set);
    }

    const commentsMap = new Map<string, ExploreStoryCommentItem[]>();
    for (const row of (commentsRes.data ?? []) as ExploreStoryCommentItem[]) {
      const freshProf = profileMap.get(row.user_id);
      const hydrated: ExploreStoryCommentItem = {
        ...row,
        username: freshProf?.username || row.username,
        avatar_url: freshProf?.avatar_url ?? row.avatar_url ?? null,
      };
      const list = commentsMap.get(row.story_id) ?? [];
      list.push(hydrated);
      commentsMap.set(row.story_id, list);
    }

    const ownerProf = profileMap.get(targetUserId);
    const stories: ExploreStoryItem[] = rows.map((r) => {
      const likeUsers = likesMap.get(r.id as string) ?? new Set<string>();
      return {
        id: r.id as string,
        user_id: r.user_id as string,
        username: ownerProf?.username || (r.username as string) || "Rider",
        avatar_url: ownerProf?.avatar_url ?? (r.avatar_url as string | null) ?? null,
        image_url: r.image_url as string,
        caption: (r.caption as string) || "",
        created_at: r.created_at as string,
        expires_at: r.expires_at as string,
        likes_count: likeUsers.size,
        liked_by_me: Boolean(viewerUserId && likeUsers.has(viewerUserId)),
        comments: commentsMap.get(r.id as string) ?? [],
      };
    });

    const latest = stories[stories.length - 1];
    return {
      user_id: targetUserId,
      username: latest.username,
      avatar_url: latest.avatar_url,
      stories,
      latest_at: latest.created_at,
    };
  } catch {
    return null;
  }
}

export interface ExploreStoryViewerItem {
  viewer_id: string;
  username: string;
  avatar_url: string | null;
  viewed_at: string;
}

export async function recordStoryView(
  supabase: ReturnType<typeof createClient>,
  storyId: string,
  viewerId: string
): Promise<void> {
  try {
    await supabase.from("explore_story_views").upsert(
      {
        story_id: storyId,
        viewer_id: viewerId,
        viewed_at: new Date().toISOString(),
      },
      { onConflict: "story_id,viewer_id" }
    );
  } catch {
    // Non-blocking telemetry when table hasn't been migrated yet
  }
}

export async function loadStoryViewers(
  supabase: ReturnType<typeof createClient>,
  storyId: string
): Promise<ExploreStoryViewerItem[]> {
  try {
    const { data, error } = await supabase.rpc("get_story_viewers", {
      p_story_id: storyId,
    });
    if (!error && Array.isArray(data)) {
      return data as ExploreStoryViewerItem[];
    }
    return [];
  } catch {
    return [];
  }
}

const NOTIF_SEEN_PREFIX = "skuterran_notif_seen_";

export function readLocalNotificationsSeenMs(userId: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(`${NOTIF_SEEN_PREFIX}${userId}`);
    if (!raw) return 0;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : 0;
  } catch {
    return 0;
  }
}

export async function getNotificationsSeenMs(
  supabase: ReturnType<typeof createClient>,
  userId: string
): Promise<number> {
  let seenMs = readLocalNotificationsSeenMs(userId);
  try {
    const { data } = await supabase
      .from("user_settings")
      .select("notifications_seen_at")
      .eq("user_id", userId)
      .maybeSingle();
    const dbIso = data?.notifications_seen_at;
    if (typeof dbIso === "string") {
      const dbMs = Date.parse(dbIso);
      if (Number.isFinite(dbMs) && dbMs > seenMs) {
        seenMs = dbMs;
        try {
          localStorage.setItem(`${NOTIF_SEEN_PREFIX}${userId}`, dbIso);
        } catch {
          // Ignore storage quota errors
        }
      }
    }
  } catch {
    // Column might not be migrated yet; localStorage value still works
  }
  return seenMs;
}

export async function markNotificationsSeen(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  latestCreatedAt?: string
): Promise<void> {
  const seenIso =
    latestCreatedAt && Number.isFinite(Date.parse(latestCreatedAt))
      ? latestCreatedAt
      : new Date().toISOString();

  if (typeof window !== "undefined") {
    try {
      const prevMs = readLocalNotificationsSeenMs(userId);
      const nextMs = Date.parse(seenIso);
      if (nextMs >= prevMs) {
        localStorage.setItem(`${NOTIF_SEEN_PREFIX}${userId}`, seenIso);
      }
      window.dispatchEvent(new Event("skuterran-notifications-seen"));
    } catch {
      // Ignore
    }
  }

  try {
    await supabase
      .from("user_settings")
      .upsert(
        { user_id: userId, notifications_seen_at: seenIso },
        { onConflict: "user_id" }
      );
  } catch {
    // Safe fallback if migration 0027 hasn't run yet
  }
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatPostTimestamp(iso: string): string {
  const date = new Date(iso);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export async function compressExplorePhoto(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(objectUrl);
      try {
        for (const maxSide of [1280, 960, 720]) {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas unavailable");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const encode = (q: number) =>
            new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", q));

          for (const q of [0.86, 0.76, 0.64, 0.5, 0.38]) {
            const blob = await encode(q);
            if (blob && blob.size <= 950 * 1024) {
              resolve(blob.type === "image/jpeg" ? blob : new Blob([blob], { type: "image/jpeg" }));
              return;
            }
          }
        }
        throw new Error("Could not compress photo under 1 MB.");
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unsupported image format. Please choose a photo."));
    };
    img.src = objectUrl;
  });
}

export async function uploadExplorePhoto(userId: string, file: File, folder: "feed" | "story"): Promise<string> {
  const compressed = await compressExplorePhoto(file);
  const path = `${userId}/${folder}-${crypto.randomUUID()}.jpg`;
  const bucket = createClient().storage.from("explore-media");
  const { error } = await bucket.upload(path, compressed, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) {
    throw new Error(`Photo upload failed: ${error.message}`);
  }
  return bucket.getPublicUrl(path).data.publicUrl;
}
