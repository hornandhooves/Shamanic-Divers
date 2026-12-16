import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { loadPublicSupabaseEnv } from "./env";

/**
 * Typed Supabase client for Server Components, Server Actions and Route Handlers.
 * Uses the publishable key and the caller's session cookies, so RLS applies. Privileged
 * (service-role) access is deliberately not provided here; add it in a separate server-only module when needed.
 */
export async function createServerSupabase() {
  const env = loadPublicSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (items) => {
          try {
            for (const { name, value, options } of items) cookieStore.set(name, value, options);
          } catch {
            // Called from a Server Component, where cookies are read-only. Safe to ignore when
            // a middleware refreshes the session.
          }
        },
      },
    },
  );
}
