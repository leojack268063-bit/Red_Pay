
import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const access = await getAdminDatabaseAccess("owner");

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const { data, error } = await access.supabase
    .from("bank_accounts")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error) {
    logSupabaseError("GET /api/admin/bank-accounts", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ accounts: data ?? [] });
}

export async function POST(request: NextRequest) {
  const access = await getAdminDatabaseAccess("owner");

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  try {
    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Account details are required" },
        { status: 400 },
      );
    }

    const values = body as Record<string, unknown>;

    const accountName = values.accountName;
    const bankName = values.bankName;
    const accountNumber = values.accountNumber;
    const paymentPurpose = values.paymentPurpose;

    if (
      typeof accountName !== "string" ||
      !accountName.trim() ||
      typeof bankName !== "string" ||
      !bankName.trim() ||
      typeof accountNumber !== "string" ||
      !/^\d{10}$/.test(accountNumber.trim()) ||
      typeof paymentPurpose !== "string" ||
      !paymentPurpose.trim()
    ) {
      return NextResponse.json(
        { error: "Valid account details are required" },
        { status: 400 },
      );
    }

    const payload = {
      account_name: accountName.trim(),
      bank_name: bankName.trim(),
      account_number: accountNumber.trim(),
      payment_purpose: paymentPurpose.trim(),
      is_active: values.active !== false,
    };

    const { data, error } = await access.supabase
      .from("bank_accounts")
      .insert(payload)
      .select("*")
      .single();

 if (error) {
  logSupabaseError("POST /api/admin/bank-accounts insert", error);

  return NextResponse.json(
    {
      error: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
    },
    { status: 500 },
  );
}

    return NextResponse.json({ account: data }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/bank-accounts unexpected error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while creating the bank account" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminDatabaseAccess("owner");

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  try {
    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Account details are required" },
        { status: 400 },
      );
    }

    const values = body as Record<string, unknown>;

    if (typeof values.id !== "string" || !values.id) {
      return NextResponse.json(
        { error: "Account ID is required" },
        { status: 400 },
      );
    }

    const updates: Record<string, unknown> = {};

    if (typeof values.accountName === "string") {
      updates.account_name = values.accountName.trim();
    }

    if (typeof values.bankName === "string") {
      updates.bank_name = values.bankName.trim();
    }

    if (typeof values.accountNumber === "string") {
      if (!/^\d{10}$/.test(values.accountNumber.trim())) {
        return NextResponse.json(
          { error: "Account number must contain exactly 10 digits" },
          { status: 400 },
        );
      }

      updates.account_number = values.accountNumber.trim();
    }

    if (typeof values.paymentPurpose === "string") {
      updates.payment_purpose = values.paymentPurpose.trim();
    }

    if (typeof values.active === "boolean") {
      updates.is_active = values.active;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "At least one account field is required" },
        { status: 400 },
      );
    }

    const { data, error } = await access.supabase
      .from("bank_accounts")
      .update(updates)
      .eq("id", values.id)
      .select("*")
      .maybeSingle();

    if (error) {
      logSupabaseError("PATCH /api/admin/bank-accounts update", error);

      return NextResponse.json(
        { error: error.message },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Bank account not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ account: data });
  } catch (error) {
    console.error("PATCH /api/admin/bank-accounts unexpected error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while updating the bank account" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const access = await getAdminDatabaseAccess("owner");

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const id = request.nextUrl.searchParams.get("id");

  if (!id) {
    return NextResponse.json(
      { error: "Account ID is required" },
      { status: 400 },
    );
  }

  const { data, error } = await access.supabase
    .from("bank_accounts")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    logSupabaseError("DELETE /api/admin/bank-accounts", error);

    return NextResponse.json(
      { error: error.message },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Bank account not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ deleted: true });
}
