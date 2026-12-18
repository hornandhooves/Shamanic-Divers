import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { loadPublicSupabaseEnv } from "./env";

/**
 * Typed anonymous Supabase client for public, cacheable reads (catalog). No cookies, no session:
 * the caller is always the `anon` role, so RLS shows published rows only.
 */
export function createPublicSupabase() {
  const env = loadPublicSupabaseEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
