import { NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const { data, error } = await access.supabase.rpc("get_admin_overview");
  if (error) {
    logSupabaseError("GET /api/admin/overview get_admin_overview", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ overview: data });
}
