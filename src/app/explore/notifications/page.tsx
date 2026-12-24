"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, MessageCircle, User } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatRelativeTime, markNotificationsSeen } from "@/lib/explore-media";

interface ExploreNotificationRow {
  activity_id: string;
  activity_type: "post_like" | "post_comment" | "post_reply" | "story_like" | "story_comment";
  actor_id: string;
  actor_username: string;
  actor_avatar_url: string | null;
  target_id: string;
  target_image_url: string;
  comment_body: string | null;
  created_at: string;
}

export default function ExploreNotificationsPage() {
  const [items, setItems] = useState<ExploreNotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const [{ data: { session } }, { data }] = await Promise.all([
          supabase.auth.getSession(),
          supabase.rpc("get_explore_notifications"),
        ]);
        const rows = Array.isArray(data) ? (data as ExploreNotificationRow[]) : [];
        setItems(rows);
        if (session?.user?.id) {
          const newestIso = rows[0]?.created_at;
          await markNotificationsSeen(supabase, session.user.id, newestIso);
        }
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const renderDescription = (item: ExploreNotificationRow) => {
    switch (item.activity_type) {
      case "post_like":
        return "liked your post.";
      case "post_comment":
        return `commented on your post: "${item.comment_body ?? ""}"`;
      case "post_reply":
        return `replied to your comment: "${item.comment_body ?? ""}"`;
      case "story_like":
        return "liked your story.";
      case "story_comment":
        return `replied to your story: "${item.comment_body ?? ""}"`;
    }
  };

  return (
    <AppShell hideNav>
      <div className="space-y-4">
        <PageHeader
          backHref="/explore"
          backLabel="Back to Explore"
          title="Notifications"
        />

        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-8 text-center space-y-2 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <Heart className="mx-auto h-7 w-7 text-[#37BD6B]" />
            <p className="text-sm font-bold text-[#1C1C1E]">
              No activity yet
            </p>
            <p className="text-xs text-[#768190]">
              Likes and comments on your posts and stories will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const isComment =
                item.activity_type === "post_comment" ||
                item.activity_type === "post_reply" ||
                item.activity_type === "story_comment";
              const isStory =
                item.activity_type === "story_like" ||
                item.activity_type === "story_comment";
              const targetHref = isStory
                ? `/explore?story=${item.target_id}`
                : `/explore?post=${item.target_id}${isComment ? "&comments=1" : ""}`;
              return (
                <Link
                  key={item.activity_id}
                  href={targetHref}
                  className="flex items-center gap-3 rounded-2xl border border-[#E6EAEF] bg-white p-3 shadow-[0_2px_10px_rgba(28,28,30,0.03)] transition-colors hover:border-[#37BD6B]/50"
                >
                  <div className="relative shrink-0">
                    {item.actor_avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.actor_avatar_url}
                        alt={item.actor_username}
                        className="h-11 w-11 rounded-full border border-[#E6EAEF] object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E6EAEF] bg-[#F3F5F7] text-[#37BD6B]">
                        <User className="h-5 w-5" />
                      </div>
                    )}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-white ${
                        isComment ? "bg-[#37BD6B]" : "bg-[#F06464]"
                      }`}
                    >
                      {isComment ? (
                        <MessageCircle className="h-2.5 w-2.5" />
                      ) : (
                        <Heart className="h-2.5 w-2.5 fill-current" />
                      )}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-snug text-[#1C1C1E]">
                      <span className="font-bold mr-1">
                        @{item.actor_username}
                      </span>
                      <span className="text-[#768190]">
                        {renderDescription(item)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#768190]">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.target_image_url}
                    alt="Post thumbnail"
                    className="h-11 w-11 shrink-0 rounded-xl border border-[#E6EAEF] object-cover"
                  />
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
