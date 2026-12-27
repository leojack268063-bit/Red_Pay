import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

type TapEarnSettings = {
  enabled: boolean;
  rewardAmount: number;
  intervalHours: number;
  intervalMinutes: number;
  dailyLimit: number;
};

function isTapEarnSettings(value: unknown): value is TapEarnSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const settings = value as Record<string, unknown>;

  return (
    typeof settings.enabled === "boolean" &&
    typeof settings.rewardAmount === "number" &&
    Number.isFinite(settings.rewardAmount) &&
    settings.rewardAmount > 0 &&
    settings.rewardAmount <= 999_999_999_999.99 &&
    Number(settings.rewardAmount.toFixed(2)) === settings.rewardAmount &&
    typeof settings.intervalHours === "number" &&
    Number.isInteger(settings.intervalHours) &&
    settings.intervalHours >= 0 &&
    settings.intervalHours <= 720 &&
    typeof settings.intervalMinutes === "number" &&
    Number.isInteger(settings.intervalMinutes) &&
    settings.intervalMinutes >= 0 &&
    settings.intervalMinutes <= 59 &&
    settings.intervalHours * 60 + settings.intervalMinutes > 0 &&
    settings.intervalHours * 60 + settings.intervalMinutes <= 43_200 &&
    typeof settings.dailyLimit === "number" &&
    Number.isInteger(settings.dailyLimit) &&
    settings.dailyLimit >= 1 &&
    settings.dailyLimit <= 1000
  );
}

function getSettings(value: unknown): TapEarnSettings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const status = value as Record<string, unknown>;
  const settings = {
    enabled: status.enabled,
    rewardAmount: status.rewardAmount,
    intervalHours: status.intervalHours,
    intervalMinutes: status.intervalMinutes,
    dailyLimit: status.dailyLimit,
  };
  return isTapEarnSettings(settings) ? settings : null;
}

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const { data, error } = await access.supabase.rpc("get_tap_earn_status");
  if (error) {
    logSupabaseError("GET /api/admin/tap-earn-settings get_tap_earn_status", error);
    const missingFunction = error.code === "PGRST202" || error.code === "42883";
    return NextResponse.json({
      error: missingFunction
        ? "Tap & Earn database functions are not configured."
        : "Could not load Tap & Earn settings",
      ...(process.env.NODE_ENV === "development" ? { detail: error.message, code: error.code } : {}),
    }, { status: missingFunction ? 503 : 500 });
  }

  const settings = getSettings(data);
  if (!settings) {
    return NextResponse.json({ error: "Tap & Earn settings returned an invalid response" }, { status: 500 });
  }

  return NextResponse.json({ settings }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid Tap & Earn settings request" }, { status: 400 });
  }

  if (!isTapEarnSettings(body)) {
    return NextResponse.json({ error: "Enter a valid reward, interval, and daily claim limit" }, { status: 400 });
  }

  const { error } = await access.supabase.rpc("admin_update_tap_earn_settings", {
    p_enabled: body.enabled,
    p_reward_amount: body.rewardAmount,
    p_interval_hours: body.intervalHours,
    p_interval_minutes: body.intervalMinutes,
    p_daily_limit: body.dailyLimit,
  });
  if (error) {
    logSupabaseError("PUT /api/admin/tap-earn-settings admin_update_tap_earn_settings", error);
    const missingFunction = error.code === "PGRST202" || error.code === "42883";
    const message = error.message.toLowerCase();
    const status = missingFunction
      ? 503
      : message.includes("administrator access required")
        ? 403
        : message.includes("invalid") || message.includes("must be")
          ? 400
          : 500;
    return NextResponse.json({
      error: missingFunction
        ? "The admin Tap & Earn settings function is not configured."
        : status === 403
          ? "Administrator access required"
          : status === 400
            ? error.message
            : "Could not save Tap & Earn settings",
      ...(process.env.NODE_ENV === "development" ? { detail: error.message, code: error.code } : {}),
    }, { status });
  }

  const { data: savedData, error: savedError } = await access.supabase.rpc("get_tap_earn_status");
  if (savedError) {
    logSupabaseError("PUT /api/admin/tap-earn-settings confirm saved settings", savedError);
    return NextResponse.json({ error: "Settings were saved, but could not be reloaded" }, { status: 500 });
  }

  const settings = getSettings(savedData);
  if (!settings) {
    return NextResponse.json({ error: "Saved Tap & Earn settings returned an invalid response" }, { status: 500 });
  }

  return NextResponse.json({ settings });
}
