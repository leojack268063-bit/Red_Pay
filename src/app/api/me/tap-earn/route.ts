import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

function isMissingFunction(error: { code?: string }) {
  return error.code === "PGRST202" || error.code === "42883";
}

function diagnostic(error: { message: string; code?: string; hint?: string; details?: string }) {
  return process.env.NODE_ENV === "development"
    ? { detail: error.message, code: error.code, hint: error.hint, details: error.details }
    : {};
}

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/tap-earn auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("get_tap_earn_status");
  if (error) {
    logSupabaseError("GET /api/me/tap-earn get_tap_earn_status", error);
    return NextResponse.json({
      error: isMissingFunction(error)
        ? "Tap & Earn is not configured. Apply the Tap & Earn database migration."
        : "Could not load Tap & Earn status",
      ...diagnostic(error),
    }, { status: isMissingFunction(error) ? 503 : 500 });
  }

  return NextResponse.json({ status: data }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("POST /api/me/tap-earn auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("claim_tap_earn_reward");
  if (error) {
    logSupabaseError("POST /api/me/tap-earn claim_tap_earn_reward", error);
    const message = error.message.toLowerCase();
    const status = isMissingFunction(error)
      ? 503
      : message.includes("authentication required")
        ? 401
        : message.includes("disabled")
          ? 403
          : message.includes("not available") || message.includes("daily limit")
            ? 409
            : 500;

    return NextResponse.json({
      error: status === 503
        ? "Tap & Earn is not configured. Apply the Tap & Earn database migration."
        : status === 401
          ? "Authentication required"
          : status === 403
            ? "Tap & Earn is currently paused"
            : status === 409
              ? error.message
              : "Could not claim your Tap & Earn reward",
      ...diagnostic(error),
    }, { status });
  }

  return NextResponse.json({ claim: data });
}
