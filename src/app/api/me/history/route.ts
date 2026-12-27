import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/history auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { data, error } = await supabase.from("wallet_transactions").select("id,transaction_type,amount,description,reference,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(250);
  if (error) {
    logSupabaseError("GET /api/me/history wallet_transactions", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ transactions: data ?? [] });
}
