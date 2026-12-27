import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function POST(request: NextRequest) {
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
      logSupabaseError("POST /api/withdrawals/submit auth.getUser", authError);
    }

    return privateJson({ error: "Authentication required" }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ error: "Invalid withdrawal request" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return privateJson({ error: "Complete all withdrawal details" }, 400);
  }

  const values = body as Record<string, unknown>;
  const code =
    typeof values.code === "string" ? values.code.trim().toUpperCase() : "";
  const amount =
    typeof values.amount === "number" ? values.amount : Number.NaN;
  const bankName =
    typeof values.bankName === "string" ? values.bankName.trim() : "";
  const accountName =
    typeof values.accountName === "string" ? values.accountName.trim() : "";
  const accountNumber =
    typeof values.accountNumber === "string" ? values.accountNumber.trim() : "";
  const requestToken =
    typeof values.requestToken === "string" ? values.requestToken.trim() : "";

  if (
    !code ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !bankName ||
    !accountName ||
    !/^\d{10}$/.test(accountNumber) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestToken,
    )
  ) {
    return privateJson(
      {
        error:
          "Complete all withdrawal details with a valid 10-digit account number and request token.",
      },
      400,
    );
  }

  const { data, error } = await supabase.rpc("submit_withdrawal_request", {
    p_code: code,
    p_amount: amount,
    p_bank_name: bankName,
    p_account_name: accountName,
    p_account_number: accountNumber,
    p_request_token: requestToken,
  });

  if (error) {
    logSupabaseError(
      "POST /api/withdrawals/submit submit_withdrawal_request",
      error,
    );

    if (error.code === "PGRST202" || error.code === "42883") {
      return privateJson(
        {
          error:
            "The database is missing the idempotent withdrawal submission function. An administrator must apply the latest withdrawal migration before submissions can resume.",
        },
        503,
      );
    }

    const businessErrors = [
      "Authentication required",
      "Enter a valid withdrawal amount",
      "Complete valid bank details",
      "Wallet not found",
      "Insufficient earned balance",
      "An active eligible membership is required",
      "Withdrawal fee and minimum settings are not configured correctly",
      "Withdrawal is below the configured minimum",
      "Wrong, expired, or exhausted withdrawal key",
      "This request token was already used with different withdrawal details",
    ];
    const businessError = businessErrors.find((message) =>
      error.message.includes(message),
    );
    if (businessError) {
      return privateJson(
        { error: businessError },
        businessError === "Authentication required"
          ? 401
          : businessError.startsWith("This request token")
            ? 409
            : 400,
      );
    }

    return privateJson(
      { error: "Could not submit your withdrawal request. Please try again." },
      500,
    );
  }

  return privateJson({ withdrawal: data });
}
