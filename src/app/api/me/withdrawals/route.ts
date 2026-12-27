import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return privateJson({ error: "Supabase is not configured" }, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    if (authError) {
      logSupabaseError("GET /api/me/withdrawals auth.getUser", authError);
    }

    return privateJson({ error: "Authentication required" }, 401);
  }

  const { data, error } = await supabase
    .from("withdrawal_requests")
    .select(
      "id,reference:payout_reference,requested_amount:amount_ngn,fee:fee_ngn,net_payout:net_amount_ngn,status,created_at",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    logSupabaseError("GET /api/me/withdrawals withdrawal_requests", error);
    return privateJson(
      { error: "Could not load your withdrawal history" },
      500,
    );
  }

  return privateJson({ userId: user.id, withdrawals: data ?? [] });
}
