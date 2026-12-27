import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/overview auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [profileResult, walletResult, transactionsResult] = await Promise.all([
    supabase.from("profiles").select("full_name,username,location,referral_code,account_status").eq("id", user.id).maybeSingle(),
    supabase.from("wallets").select("promotional_balance,earned_balance,pending_balance").eq("user_id", user.id).maybeSingle(),
    supabase.from("wallet_transactions").select("id,transaction_type,amount,description,reference,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
  ]);

  const results = [
    ["profiles", profileResult.error],
    ["wallets", walletResult.error],
    ["wallet_transactions", transactionsResult.error],
  ] as const;
  for (const [table, error] of results) {
    if (error) logSupabaseError(`GET /api/me/overview ${table}`, error);
  }
  const failed = results.find(([, error]) => error);
  if (failed) {
    return NextResponse.json({ error: `Could not load ${failed[0]}` }, { status: 500 });
  }

  return NextResponse.json({
    profile: profileResult.data,
    email: user.email ?? null,
    wallet: walletResult.data,
    transactions: transactionsResult.data ?? [],
  });
}
