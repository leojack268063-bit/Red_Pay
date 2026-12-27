import { NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { createServiceSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

type PaymentQueueItem = {
  id: string;
  user_id: string;
  plan_id: string;
  amount_ngn: number;
  payment_method: string;
  payment_reference: string;
  receipt_path: string | null;
  receipt_signed_url: string | null;
  status: string;
  admin_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  payment_type: "membership" | "access-key";
  plan: { plan_name: string; plan_code: string } | null;
  profile: { full_name: string; username: string | null } | null;
};

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }
  const storage = createServiceSupabase();
  if (!storage) {
    return NextResponse.json({ error: "Payment service is not configured" }, { status: 503 });
  }

  const [membershipResult, keyPaymentResult] = await Promise.all([
    access.supabase
      .from("payment_submissions")
      .select("id,user_id,plan_id,amount_ngn,payment_method,payment_reference,receipt_path,status,admin_note,reviewed_by,reviewed_at,membership_id,created_at,plan:membership_plans!payment_submissions_plan_id_fkey(plan_name,plan_code),profile:profiles!payment_submissions_user_id_fkey(full_name,username)")
      .order("created_at", { ascending: false })
      .limit(250),
    access.supabase
      .from("access_key_payments")
      .select("id,user_id,product_id,amount,payment_method,payment_reference,receipt_path,status,admin_note,reviewed_by,reviewed_at,created_at")
      .order("created_at", { ascending: false })
      .limit(250),
  ]);
  if (membershipResult.error) {
    logSupabaseError("GET /api/admin/payments payment_submissions", membershipResult.error);
    return NextResponse.json({ error: "Could not load membership payment submissions" }, { status: 500 });
  }
  if (keyPaymentResult.error) {
    logSupabaseError("GET /api/admin/payments access_key_payments", keyPaymentResult.error);
    return NextResponse.json({ error: "Could not load access-key payment submissions" }, { status: 500 });
  }

  const keyPayments = keyPaymentResult.data ?? [];
  const userIds = [...new Set(keyPayments.map((payment) => payment.user_id))];
  const productIds = [...new Set(keyPayments.map((payment) => payment.product_id))];
  const [profilesResult, productsResult] = await Promise.all([
    userIds.length
      ? access.supabase.from("profiles").select("id,full_name,username").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
    productIds.length
      ? access.supabase.from("access_products").select("id,name").in("id", productIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (profilesResult.error) {
    logSupabaseError("GET /api/admin/payments access-key profiles", profilesResult.error);
    return NextResponse.json({ error: "Could not load access-key customer profiles" }, { status: 500 });
  }
  if (productsResult.error) {
    logSupabaseError("GET /api/admin/payments access_products", productsResult.error);
    return NextResponse.json({ error: "Could not load access-key products" }, { status: 500 });
  }

  const profileById = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));
  const productById = new Map((productsResult.data ?? []).map((product) => [product.id, product]));
  const membershipItems: PaymentQueueItem[] = (membershipResult.data ?? []).map((submission) => {
    const plan = Array.isArray(submission.plan) ? submission.plan[0] : submission.plan;
    const profile = Array.isArray(submission.profile) ? submission.profile[0] : submission.profile;
    return {
      ...submission,
      amount_ngn: Number(submission.amount_ngn),
      payment_type: "membership",
      plan,
      profile,
      receipt_signed_url: null,
    };
  });
  const accessKeyItems: PaymentQueueItem[] = keyPayments.map((payment) => {
    const product = productById.get(payment.product_id);
    return {
      id: payment.id,
      user_id: payment.user_id,
      plan_id: payment.product_id,
      amount_ngn: Number(payment.amount),
      payment_method: payment.payment_method,
      payment_reference: payment.payment_reference,
      receipt_path: payment.receipt_path,
      receipt_signed_url: null,
      status: payment.status,
      admin_note: payment.admin_note,
      reviewed_by: payment.reviewed_by,
      reviewed_at: payment.reviewed_at,
      created_at: payment.created_at,
      payment_type: "access-key",
      plan: product ? { plan_name: product.name, plan_code: product.id } : null,
      profile: profileById.get(payment.user_id) ?? null,
    };
  });

  const submissions = [...membershipItems, ...accessKeyItems]
    .sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime())
    .slice(0, 250);
  const withSignedReceipts = await Promise.all(submissions.map(async (submission) => {
    if (!submission.receipt_path) return submission;
    const { data: signed, error: signedUrlError } = await storage.storage
      .from("payment-receipts")
      .createSignedUrl(submission.receipt_path, 300);
    if (signedUrlError) {
      logSupabaseError("GET /api/admin/payments sign receipt_path", signedUrlError);
    }
    return { ...submission, receipt_signed_url: signed?.signedUrl ?? null };
  }));

  return NextResponse.json({ submissions: withSignedReceipts });
}
