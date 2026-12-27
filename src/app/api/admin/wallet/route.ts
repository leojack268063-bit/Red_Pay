import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

const userIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxBalance = 999_999_999_999.99;

export async function GET(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const { data, error } = await access.supabase.rpc("get_admin_wallet_dashboard", {
    p_query: query || null,
  });
  if (error) {
    logSupabaseError("GET /api/admin/wallet get_admin_wallet_dashboard", error);
    return NextResponse.json({ error: "Could not load wallet management data" }, { status: 500 });
  }

  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid wallet update request" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "User ID and promotional balance are required" }, { status: 400 });
  }

  const values = body as Record<string, unknown>;
  const amount = values.promotionalBalance;
  if (
    typeof values.userId !== "string" ||
    !userIdPattern.test(values.userId) ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > maxBalance ||
    Number(amount.toFixed(2)) !== amount
  ) {
    return NextResponse.json({ error: "Enter a valid user and promotional balance" }, { status: 400 });
  }

  const { data, error } = await access.supabase.rpc("admin_update_promotional_balance", {
    p_user_id: values.userId,
    p_new_balance: amount,
  });
  if (error) {
    logSupabaseError("PATCH /api/admin/wallet admin_update_promotional_balance", error);
    return NextResponse.json({ error: "Could not update promotional balance" }, { status: 500 });
  }

  return NextResponse.json({ wallet: data });
}
