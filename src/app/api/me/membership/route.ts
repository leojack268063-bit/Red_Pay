import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/membership auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("user_memberships")
    .select("id,user_id,plan_id,status,starts_at,expires_at,payment_reference,activated_at,created_at,plan:membership_plans!user_memberships_plan_id_fkey(id,plan_code,plan_name,description,price_ngn,duration_days,benefits)")
    .eq("user_id", user.id)
    .in("status", ["active", "approved"])
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    logSupabaseError("GET /api/me/membership user_memberships", error);
    return NextResponse.json({ error: "Could not load current membership" }, { status: 500 });
  }

  const now = Date.now();
  const membership = (data ?? []).find((item) => {
    const startsAt = item.starts_at ? new Date(item.starts_at).getTime() : 0;
    const expiresAt = item.expires_at ? new Date(item.expires_at).getTime() : Number.POSITIVE_INFINITY;
    return startsAt <= now && expiresAt > now;
  }) ?? null;

  if (!membership) return NextResponse.json({ membership: null });

  const { data: payment, error: paymentError } = await supabase
    .from("payment_submissions")
    .select("amount_ngn")
    .eq("user_id", user.id)
    .eq("membership_id", membership.id)
    .eq("status", "approved")
    .maybeSingle();

  if (paymentError) {
    logSupabaseError("GET /api/me/membership payment_submissions", paymentError);
    return NextResponse.json({ error: "Could not load membership payment details" }, { status: 500 });
  }

  return NextResponse.json({
    membership: {
      ...membership,
      amount_paid_ngn: payment ? Number(payment.amount_ngn) : null,
    },
  });
}
