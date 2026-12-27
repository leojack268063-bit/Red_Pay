  import { createServerClient } from "@supabase/ssr";
  import { createClient as createSupabaseClient } from "@supabase/supabase-js";
  import { cookies } from "next/headers";

  export async function createServerSupabase() {
    const cookieStore = await cookies();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return null;

    return createServerClient(url, key, {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Server Components cannot write cookies; src/proxy.ts refreshes sessions.
          }
        },
      },
    });
  }

  export function createServiceSupabase() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    return createSupabaseClient(url, key, { auth: { persistSession: false } });
  }
