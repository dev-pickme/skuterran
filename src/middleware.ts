import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // Only auth screens need the Supabase session check. Keeping it off the
  // rest of the app prevents external auth latency from blocking page routing.
  matcher: ["/login", "/signup"],
};
