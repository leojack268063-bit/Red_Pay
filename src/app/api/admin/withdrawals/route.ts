import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { createServiceSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

function isDatabaseSetupError(code: string | undefined) {
  return ["PGRST202", "PGRST205", "42883", "42P01"].includes(code ?? "");
}

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return json({ error: access.message }, access.status);

  const storage = createServiceSupabase();
  if (!storage) return json({ error: "Payment service is not configured" }, 503);

  const { data: requests, error } = await access.supabase
    .from("withdrawal_requests")
    .select("*, profiles:user_id(full_name,username)")
    .order("created_at", { ascending: false })
    .limit(250);

  if (error) {
    logSupabaseError("GET /api/admin/withdrawals withdrawal_requests", error);
    return json(
      { error: "Could not load withdrawal requests" },
      isDatabaseSetupError(error.code) ? 503 : 500,
    );
  }

  const withdrawalIds = (requests ?? []).map((request) => request.id);
  const bankAccountIds = [
    ...new Set(
      (requests ?? [])
        .map((request) => request.bank_account_id)
        .filter((id): id is string => typeof id === "string"),
    ),
  ];

  const [{ data: bankAccounts, error: bankError }, { data: proofData, error: proofError }] =
    await Promise.all([
      bankAccountIds.length
        ? storage
            .from("user_bank_accounts")
            .select("id,account_name,account_number,bank_name")
            .in("id", bankAccountIds)
        : Promise.resolve({ data: [], error: null }),
      withdrawalIds.length
        ? storage
            .from("withdrawal_fee_proofs")
            .select("id,withdrawal_id,proof_url,status,created_at")
            .in("withdrawal_id", withdrawalIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (bankError) {
    logSupabaseError("GET /api/admin/withdrawals user_bank_accounts", bankError);
    return json(
      { error: "Could not load withdrawal bank details" },
      isDatabaseSetupError(bankError.code) ? 503 : 500,
    );
  }
  if (proofError) {
    logSupabaseError("GET /api/admin/withdrawals withdrawal_fee_proofs", proofError);
    return json(
      { error: "Could not load withdrawal fee proofs" },
      isDatabaseSetupError(proofError.code) ? 503 : 500,
    );
  }

  const accountsById = new Map((bankAccounts ?? []).map((account) => [account.id, account]));
  const proofsByWithdrawal = new Map<string, typeof proofData>();
  for (const proof of proofData ?? []) {
    const proofs = proofsByWithdrawal.get(proof.withdrawal_id) ?? [];
    proofs.push(proof);
    proofsByWithdrawal.set(proof.withdrawal_id, proofs);
  }

  const withdrawals = await Promise.all(
    (requests ?? []).map(async (request) => {
      const feeProofs = await Promise.all(
        (proofsByWithdrawal.get(request.id) ?? []).map(async (proof) => {
          const { data: signed, error: signedError } = await storage.storage
            .from("payment-receipts")
            .createSignedUrl(proof.proof_url, 300);
          if (signedError) {
            logSupabaseError("GET /api/admin/withdrawals sign fee proof", signedError);
          }
          return {
            id: proof.id,
            status: proof.status,
            created_at: proof.created_at,
            proof_signed_url: signed?.signedUrl ?? null,
          };
        }),
      );

      return {
        ...request,
        bank_account: accountsById.get(request.bank_account_id) ?? null,
        withdrawal_fee_proofs: feeProofs,
      };
    }),
  );

  return json({ withdrawals });
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return json({ error: access.message }, access.status);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid withdrawal review request" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Withdrawal and valid status are required" }, 400);
  }

  const values = body as Record<string, unknown>;
  const id = typeof values.id === "string" ? values.id : "";
  const status =
    typeof values.status === "string"
      ? values.status.trim().toLowerCase().replace(/-/g, "_")
      : "";
  const reason =
    typeof values.reason === "string" ? values.reason.trim().slice(0, 1000) : null;

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id,
    ) ||
    !["under_review", "approved", "processing", "paid", "rejected"].includes(status)
  ) {
    return json({ error: "Withdrawal and valid status are required" }, 400);
  }

  const { data: withdrawal, error } = await access.supabase.rpc(
    "review_withdrawal_request",
    { p_withdrawal_id: id, p_status: status, p_reason: reason },
  );
  if (error) {
    logSupabaseError("PATCH /api/admin/withdrawals review_withdrawal_request", error);
    if (isDatabaseSetupError(error.code)) {
      return json(
        { error: "Withdrawal review is not configured in the database yet." },
        503,
      );
    }

    const knownErrors = [
      "Administrator access required",
      "Withdrawal not found",
      "Withdrawal has already been finalized",
      "Only pending withdrawals can be moved under review",
      "Only pending withdrawals can be approved",
      "Only approved withdrawals can be processed",
      "Only approved or processing withdrawals can be marked paid",
      "This withdrawal cannot be rejected in its current state",
      "A valid separate fee payment proof is required before payout",
      "Reserved withdrawal balance is unavailable; manual review is required",
      "Withdrawal reservation transaction was not found",
    ];
    const knownError = knownErrors.find((message) => error.message.includes(message));
    if (knownError) {
      const statusCode =
        knownError === "Administrator access required"
          ? 403
          : knownError === "Withdrawal not found"
            ? 404
            : 409;
      return json({ error: knownError }, statusCode);
    }

    return json({ error: "Could not update this withdrawal" }, 500);
  }

  return json({ withdrawal });
}
