import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

const receiptBucket = "payment-receipts";
const maxReceiptSize = 5 * 1024 * 1024;
const allowedReceiptTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Payment service is not configured" }, { status: 503 });

  const form = await request.formData();
  const category = String(form.get("category") ?? "");
  const paymentReference = String(form.get("paymentReference") ?? "").trim();
  const catalogItemId = String(form.get("catalogItemId") ?? "");
  const file = form.get("proof");
  if (!paymentReference || !catalogItemId || !["access-key", "membership-upgrade"].includes(category)) return NextResponse.json({ error: "Valid payment details are required" }, { status: 400 });
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "A payment receipt is required" }, { status: 400 });
  }
  if (file.size > maxReceiptSize) {
    return NextResponse.json({ error: "Upload a screenshot or PDF smaller than 5 MB" }, { status: 400 });
  }
  if (!allowedReceiptTypes.has(file.type)) {
    return NextResponse.json({ error: "Only JPEG, PNG, WebP images and PDF files are accepted" }, { status: 400 });
  }

  if (category === "membership-upgrade") {
    const { data: plan, error: planError } = await service
      .from("membership_plans")
      .select("id,plan_name,plan_code,price_ngn,is_active")
      .eq("id", catalogItemId)
      .eq("is_active", true)
      .maybeSingle();
    if (planError) {
      logSupabaseError("POST /api/payments/create membership_plans", planError);
      return NextResponse.json({ error: "Could not verify the selected membership plan" }, { status: 500 });
    }
    if (!plan || Number(plan.price_ngn) <= 0) {
      return NextResponse.json({ error: "Selected membership plan is unavailable or has no configured price" }, { status: 400 });
    }

    const { data: existingMemberships, error: membershipError } = await service
      .from("user_memberships")
      .select("starts_at,expires_at")
      .eq("user_id", user.id)
      .eq("plan_id", plan.id)
      .in("status", ["active", "approved"])
      .limit(20);
    if (membershipError) {
      logSupabaseError("POST /api/payments/create existing user_memberships", membershipError);
      return NextResponse.json({ error: "Could not verify your current membership" }, { status: 500 });
    }
    const now = Date.now();
    const alreadyActive = (existingMemberships ?? []).some((membership) => {
      const startsAt = membership.starts_at ? new Date(membership.starts_at).getTime() : 0;
      const expiresAt = membership.expires_at ? new Date(membership.expires_at).getTime() : Number.POSITIVE_INFINITY;
      return startsAt <= now && expiresAt > now;
    });
    if (alreadyActive) {
      return NextResponse.json({ error: "You already have this active membership plan." }, { status: 409 });
    }

    const extension = file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await service.storage
      .from(receiptBucket)
      .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
    if (uploadError) {
      logSupabaseError("POST /api/payments/create upload membership receipt", uploadError);
      return NextResponse.json({ error: "Could not upload payment receipt" }, { status: 500 });
    }

    const { data, error } = await service
      .from("payment_submissions")
      .insert({
        user_id: user.id,
        plan_id: plan.id,
        amount_ngn: Number(plan.price_ngn),
        payment_method: "bank_transfer",
        payment_reference: paymentReference,
        receipt_path: path,
        status: "under_review",
        updated_at: new Date().toISOString(),
      })
      .select("id,plan_id,amount_ngn,payment_reference,receipt_path,status,created_at")
      .single();
    if (error) {
      logSupabaseError("POST /api/payments/create insert membership payment", error);
      const { error: removeError } = await service.storage.from(receiptBucket).remove([path]);
      if (removeError) logSupabaseError("POST /api/payments/create cleanup membership receipt", removeError);
      const duplicateReference = error.code === "23505"
        && `${error.message} ${error.details ?? ""}`.includes("payment_submission_payment_reference_key");
      if (duplicateReference) {
        return NextResponse.json({
          error: "This payment reference has already been submitted. Please check your bank transfer reference and enter the correct reference.",
          code: error.code,
        }, { status: 409 });
      }
      const diagnostic = process.env.NODE_ENV === "development"
        ? {
            detail: error.message,
            code: error.code,
            hint: error.hint,
            details: error.details,
          }
        : {};
      return NextResponse.json({
        error: "Could not save membership payment submission",
        ...diagnostic,
      }, { status: 500 });
    }

    return NextResponse.json({
      submission: {
        ...data,
        plan_name: plan.plan_name,
        amount_ngn: Number(data.amount_ngn),
      },
    }, { status: 201 });
  }

  if (category !== "access-key") {
    return NextResponse.json({ error: "Unsupported payment category" }, { status: 400 });
  }

  const { data: product, error: productError } = await service
    .from("access_products")
    .select("id,name,price")
    .eq("id", catalogItemId)
    .eq("active", true)
    .maybeSingle();
  if (productError) {
    logSupabaseError("POST /api/payments/create access_products", productError);
    return NextResponse.json({ error: "Could not verify the selected key product" }, { status: 500 });
  }
  if (!product || !Number.isFinite(Number(product.price)) || Number(product.price) <= 0) {
    return NextResponse.json({ error: "Selected key product is unavailable or has no configured price" }, { status: 400 });
  }

  const extension = file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await service.storage.from(receiptBucket).upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
  if (uploadError) {
    logSupabaseError("POST /api/payments/create upload payment proof", uploadError);
    return NextResponse.json({ error: "Could not upload payment receipt" }, { status: 500 });
  }

  const { data, error } = await service
    .from("access_key_payments")
    .insert({
      user_id: user.id,
      product_id: product.id,
      amount: Number(product.price),
      payment_method: "bank_transfer",
      payment_reference: paymentReference,
      receipt_path: path,
      status: "under_review",
    })
    .select("id,user_id,product_id,amount,payment_method,payment_reference,receipt_path,status,created_at")
    .single();
  if (error) {
    logSupabaseError("POST /api/payments/create insert access_key_payments", error);
    const { error: removeError } = await service.storage.from(receiptBucket).remove([path]);
    if (removeError) logSupabaseError("POST /api/payments/create cleanup uploaded proof", removeError);
    return NextResponse.json({ error: "Could not save key payment submission" }, { status: 500 });
  }
  return NextResponse.json({
    payment: {
      ...data,
      amount: Number(data.amount),
      category: "access-key",
      metadata: { catalogItemName: product.name },
    },
  }, { status: 201 });
}
