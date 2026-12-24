import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next-path";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const user = data?.user ?? (await supabase.auth.getUser()).data.user;
      if (user) {
        const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
        const oauthAvatar =
          (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) ||
          (typeof meta.picture === "string" && meta.picture.trim()) ||
          "";
        const oauthFullName =
          (typeof meta.full_name === "string" && meta.full_name.trim()) ||
          (typeof meta.name === "string" && meta.name.trim()) ||
          "";

        if (oauthAvatar || oauthFullName) {
          const { data: prof } = await supabase
            .from("profiles")
            .select("avatar_url, full_name")
            .eq("id", user.id)
            .maybeSingle();

          const patch: { avatar_url?: string; full_name?: string } = {};
          if (oauthAvatar && !prof?.avatar_url) patch.avatar_url = oauthAvatar;
          if (oauthFullName && !prof?.full_name) patch.full_name = oauthFullName;

          if (Object.keys(patch).length > 0) {
            await supabase.from("profiles").update(patch).eq("id", user.id);
          }
        }
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
