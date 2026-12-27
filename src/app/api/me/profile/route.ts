import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

type ServerSupabase = NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/profile auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { data, error } = await supabase.from("profiles").select("full_name,username,phone,location,referral_code").eq("id", user.id).maybeSingle();
  if (error) {
    logSupabaseError("GET /api/me/profile profiles", error);
    return NextResponse.json({ error: "Could not load profile" }, { status: 500 });
  }
  const { planName, error: membershipError } = await getCurrentMembershipName(supabase, user.id);
  if (membershipError) {
    logSupabaseError("GET /api/me/profile user_memberships", membershipError);
    return NextResponse.json({ error: "Could not load profile membership" }, { status: 500 });
  }
  return NextResponse.json({ profile: data ? { ...data, membership_level: planName } : null, email: user.email ?? null });
}

export async function PATCH(request: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("PATCH /api/me/profile auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid profile update request" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid profile update request" }, { status: 400 });
  }
  const values = body as Record<string, unknown>;
  const updates = {
    full_name: typeof values.full_name === "string" ? values.full_name.trim() : "",
    username: typeof values.username === "string" ? values.username.trim() : "",
    phone: typeof values.phone === "string" ? values.phone.trim() || null : null,
    location: typeof values.location === "string" ? values.location.trim() || null : null,
    updated_at: new Date().toISOString(),
  };
  if (!updates.full_name || !updates.username) {
    return NextResponse.json({ error: "Full name and username are required" }, { status: 400 });
  }

  const { data, error } = await supabase.from("profiles").update(updates).eq("id", user.id).select("full_name,username,phone,location,referral_code").single();
  if (error) {
    logSupabaseError("PATCH /api/me/profile profiles", error);
    return NextResponse.json({ error: "Could not update profile" }, { status: 500 });
  }
  const { planName, error: membershipError } = await getCurrentMembershipName(supabase, user.id);
  if (membershipError) {
    logSupabaseError("PATCH /api/me/profile user_memberships", membershipError);
    return NextResponse.json({ error: "Profile was updated, but membership status could not be loaded" }, { status: 500 });
  }
  return NextResponse.json({ profile: { ...data, membership_level: planName }, email: user.email ?? null });
}

async function getCurrentMembershipName(supabase: ServerSupabase, userId: string) {
  const { data, error } = await supabase
    .from("user_memberships")
    .select("starts_at,expires_at,plan:membership_plans!user_memberships_plan_id_fkey(plan_name)")
    .eq("user_id", userId)
    .in("status", ["active", "approved"])
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return { planName: "", error };

  const now = Date.now();
  const activeMembership = (data ?? []).find((membership) => {
    const startsAt = membership.starts_at ? new Date(membership.starts_at).getTime() : 0;
    const expiresAt = membership.expires_at ? new Date(membership.expires_at).getTime() : Number.POSITIVE_INFINITY;
    return startsAt <= now && expiresAt > now;
  });
  const plan = Array.isArray(activeMembership?.plan) ? activeMembership.plan[0] : activeMembership?.plan;
  return { planName: plan?.plan_name ?? "", error: null };
}
