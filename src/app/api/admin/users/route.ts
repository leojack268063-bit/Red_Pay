import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

const userIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    const { data, error } = await access.supabase
      .from("profiles")
      .select("id,full_name,username,account_status,created_at")
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) { logSupabaseError("GET /api/admin/users profiles list", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
    return NextResponse.json({ users: data ?? [] });
  }

  if (!userIdPattern.test(id)) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  const { data: user, error: userError } = await access.supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (userError) { logSupabaseError("GET /api/admin/users profiles detail", userError); return NextResponse.json({ error: userError.message }, { status: 500 }); }
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const [walletResult, transactionsResult, membershipsResult, withdrawalsResult, paymentsResult] =
    await Promise.all([
      access.supabase
        .from("wallets")
        .select("*")
        .eq("user_id", id)
        .maybeSingle(),
      access.supabase
        .from("wallet_transactions")
        .select("*")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(25),
      access.supabase
        .from("user_memberships")
        .select("id,plan_id,status,starts_at,expires_at,created_at,membership_plans:membership_plans!user_memberships_plan_id_fkey(plan_name)")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(10),
      access.supabase
        .from("withdrawal_requests")
        .select("*")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(10),
      access.supabase
        .from("payment_submissions")
        .select("*")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

  const warnings = [
    walletResult.error,
    transactionsResult.error,
    membershipsResult.error,
    withdrawalsResult.error,
    paymentsResult.error,
  ].flatMap((error) => error ? [error.message] : []);
  for (const [table, error] of [
    ["wallets", walletResult.error],
    ["wallet_transactions", transactionsResult.error],
    ["user_memberships", membershipsResult.error],
    ["withdrawal_requests", withdrawalsResult.error],
    ["payment_submissions", paymentsResult.error],
  ] as const) {
    if (error) logSupabaseError(`GET /api/admin/users ${table}`, error);
  }

  return NextResponse.json({
    user,
    wallet: walletResult.data
      ? {
          promotional_balance: Number(walletResult.data.promotional_balance ?? 0),
          earned_balance: Number(walletResult.data.earned_balance ?? 0),
          pending_balance: Number(walletResult.data.pending_balance ?? 0),
          updated_at: stringValue(walletResult.data.updated_at, ""),
        }
      : null,
    transactions: (transactionsResult.data ?? []).map((item) => {
      const row = asRecord(item);
      return {
        id: stringValue(row.id, crypto.randomUUID()),
        type: stringValue(row.type ?? row.transaction_type ?? row.category, "Transaction"),
        amount: numberValue(row.amount ?? row.value),
        balance_type: stringValue(row.balance_type ?? row.wallet_type, "Wallet"),
        description: stringValue(row.description ?? row.note ?? row.memo, "Wallet transaction"),
        reference: stringValue(row.reference ?? row.transaction_reference, ""),
        status: stringValue(row.status, "Recorded"),
        created_at: stringValue(row.created_at ?? row.transaction_date, ""),
      };
    }),
    memberships: (membershipsResult.data ?? []).map((item) => {
      const row = asRecord(item);
      const plan = asRecord(row.membership_plans);
      return {
        id: stringValue(row.id, crypto.randomUUID()),
        status: stringValue(row.status ?? row.approval_status, "Unknown"),
        starts_at: stringValue(row.starts_at, ""),
        expires_at: stringValue(row.expires_at, ""),
        created_at: stringValue(row.created_at, ""),
        membership_plans: typeof plan.plan_name === "string" ? { plan_name: plan.plan_name } : null,
        plan_id: stringValue(row.plan_id, ""),
      };
    }),
    withdrawals: (withdrawalsResult.data ?? []).map((item) => {
      const row = asRecord(item);
      return {
        id: stringValue(row.id, crypto.randomUUID()),
        reference: stringValue(row.reference, ""),
        requested_amount: numberValue(row.requested_amount ?? row.amount),
        fee: numberValue(row.fee),
        net_payout: numberValue(row.net_payout),
        status: stringValue(row.status, "Unknown"),
        bank_name: stringValue(row.bank_name, ""),
        account_name: stringValue(row.account_name, ""),
        created_at: stringValue(row.created_at, ""),
      };
    }),
    payments: (paymentsResult.data ?? []).map((item) => {
      const row = asRecord(item);
      return {
        id: stringValue(row.id, crypto.randomUUID()),
        category: typeof row.plan_id === "string" ? "Membership payment" : stringValue(row.category ?? row.type, "Payment"),
        amount: numberValue(row.amount_ngn ?? row.amount),
        payment_reference: stringValue(row.payment_reference ?? row.reference, ""),
        status: stringValue(row.status, "Unknown"),
        created_at: stringValue(row.created_at, ""),
      };
    }),
    warnings,
  });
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
    return NextResponse.json({ error: "Invalid user update request" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "User ID and account status are required" }, { status: 400 });
  }

  const values = body as Record<string, unknown>;
  if (
    typeof values.id !== "string" ||
    !userIdPattern.test(values.id) ||
    (values.accountStatus !== "active" && values.accountStatus !== "suspended")
  ) {
    return NextResponse.json({ error: "A valid user ID and account status are required" }, { status: 400 });
  }

  const { data, error } = await access.supabase
    .from("profiles")
    .update({ account_status: values.accountStatus })
    .eq("id", values.id)
    .select("id,account_status")
    .maybeSingle();

  if (error) { logSupabaseError("PATCH /api/admin/users update profiles", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  if (!data) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({ user: data });
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function numberValue(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}
