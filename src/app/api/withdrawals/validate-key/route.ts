import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid key validation request" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Enter the unique key assigned to you." }, { status: 400 });
  }

  const values = body as Record<string, unknown>;
  const code = typeof values.code === "string" ? values.code.trim().toUpperCase() : "";
  if (!code) return NextResponse.json({ valid: false, message: "Enter the unique key assigned to you." });
  const { data, error } = await supabase.rpc("validate_withdrawal_key", { p_user_id: user.id, p_code: code });
  if (error) {
    logSupabaseError("POST /api/withdrawals/validate-key validate_withdrawal_key", error);
    if (error.code === "PGRST202" || error.code === "42883") {
      return NextResponse.json(
        { error: "Withdrawal key validation is not configured. Contact support." },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: "Could not verify this withdrawal key" }, { status: 500 });
  }
  return NextResponse.json({ valid: Boolean(data), message: data ? "Key verified." : "Wrong key. This key is not assigned to your account." });
}
