"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface SavedPostItem {
  post_id: string;
  explore_posts: {
    id: string;
    username: string;
    image_url: string;
    caption: string;
  } | null;
}

export default function SavedPostsPage() {
  const [posts, setPosts] = useState<SavedPostItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSaved = async () => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) return;

        const { data } = await supabase
          .from("explore_post_saves")
          .select("post_id, explore_posts(id, username, image_url, caption)")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false });

        if (data) {
          setPosts(data as unknown as SavedPostItem[]);
        }
      } finally {
        setLoading(false);
      }
    };
    void loadSaved();
  }, []);

  return (
    <AppShell hideNav>
      <div className="space-y-4">
        <PageHeader
          backHref="/setting"
          backLabel="Back to Settings"
          title="Saved Posts"
        />

        {loading ? (
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="aspect-square animate-pulse rounded-xl bg-[#FAFAFA]"
              />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E0E5E9] bg-[#FAFAFA] p-8 text-center space-y-2">
            <Bookmark className="mx-auto h-7 w-7 text-[#768190]" />
            <p className="text-sm font-semibold text-[#1C1C1E]">
              No saved posts yet
            </p>
            <p className="text-xs text-[#768190]">
              Bookmark posts on Explore to save them here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            {posts.map((item) => {
              const post = item.explore_posts;
              if (!post) return null;
              return (
                <Link
                  key={item.post_id}
                  href={`/explore#post-${post.id}`}
                  className="aspect-square overflow-hidden rounded-xl border border-[#E0E5E9] bg-[#FAFAFA]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.image_url}
                    alt={post.caption || `Saved post by ${post.username}`}
                    className="h-full w-full object-cover"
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
