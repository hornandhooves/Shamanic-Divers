import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { loadPublicSupabaseEnv } from "./env";

/** Typed Supabase client for Client Components. Uses the publishable key; RLS applies. */
export function createBrowserSupabase() {
  const env = loadPublicSupabaseEnv();
  return createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
