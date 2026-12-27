import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/keys auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { data, error } = await supabase
    .from("access_keys")
    .select("id,code,status,valid_until,created_at,product_id,uses_total,uses_remaining")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) {
    logSupabaseError("GET /api/me/keys access_keys", error);
    return NextResponse.json({ error: "Could not load your assigned keys" }, { status: 500 });
  }
  return NextResponse.json(
    { keys: data ?? [] },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
