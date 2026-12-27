import { NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const { data, error } = await access.supabase
    .from("user_memberships")
    .select("id,user_id,plan_id,status,starts_at,expires_at,payment_reference,activated_at,created_at,profiles:profiles!user_memberships_user_id_fkey(full_name,username),membership_plans:membership_plans!user_memberships_plan_id_fkey(plan_name,price_ngn)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    logSupabaseError("GET /api/admin/memberships user_memberships", error);
    return NextResponse.json({ error: "Could not load user memberships" }, { status: 500 });
  }

  return NextResponse.json({ memberships: data ?? [] });
}
