import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const access = await getAdminDatabaseAccess("owner");
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const { data, error } = await access.supabase
    .from("bank_accounts")
    .select("id,account_name,bank_name,account_number,payment_purpose,is_active,created_at")
    .order("created_at", { ascending: false });
  if (error) { logSupabaseError("GET /api/admin/bank-accounts bank_accounts", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  return NextResponse.json({ accounts: data ?? [] });
}

export async function POST(request: NextRequest) {
  const access = await getAdminDatabaseAccess("owner");
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const body: unknown = await request.json();
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Account details are required" }, { status: 400 });
  const values = body as Record<string, unknown>;
  const payload = {
    account_name: values.accountName,
    bank_name: values.bankName,
    account_number: values.accountNumber,
    payment_purpose: values.paymentPurpose,
    is_active: values.active !== false,
  };
  if (
    typeof payload.account_name !== "string" ||
    !payload.account_name.trim() ||
    typeof payload.bank_name !== "string" ||
    !payload.bank_name.trim() ||
    typeof payload.account_number !== "string" ||
    !/^\d{10}$/.test(payload.account_number) ||
    typeof payload.payment_purpose !== "string" ||
    !payload.payment_purpose.trim()
  ) {
    return NextResponse.json({ error: "Valid account details are required" }, { status: 400 });
  }
  const { data, error } = await access.supabase.from("bank_accounts").insert(payload).select().single();
  if (error) { logSupabaseError("POST /api/admin/bank-accounts insert bank_accounts", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  return NextResponse.json({ account: data });
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminDatabaseAccess("owner");
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const body: unknown = await request.json();
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Account details are required" }, { status: 400 });
  const values = body as Record<string, unknown>;
  if (typeof values.id !== "string" || !values.id) return NextResponse.json({ error: "Account ID is required" }, { status: 400 });
  const updates: Record<string, unknown> = {};
  if (typeof values.accountName === "string") updates.account_name = values.accountName;
  if (typeof values.bankName === "string") updates.bank_name = values.bankName;
  if (typeof values.accountNumber === "string") updates.account_number = values.accountNumber;
  if (typeof values.paymentPurpose === "string") updates.payment_purpose = values.paymentPurpose;
  if (typeof values.active === "boolean") updates.is_active = values.active;
  if (Object.keys(updates).length === 0) return NextResponse.json({ error: "At least one account field is required" }, { status: 400 });
  const { data, error } = await access.supabase.from("bank_accounts").update(updates).eq("id", values.id).select().single();
  if (error) { logSupabaseError("PATCH /api/admin/bank-accounts update bank_accounts", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  return NextResponse.json({ account: data });
}

export async function DELETE(request: NextRequest) {
  const access = await getAdminDatabaseAccess("owner");
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Account ID is required" }, { status: 400 });
  const { error } = await access.supabase.from("bank_accounts").delete().eq("id", id);
  if (error) { logSupabaseError("DELETE /api/admin/bank-accounts delete bank_accounts", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  return NextResponse.json({ deleted: true });
}
