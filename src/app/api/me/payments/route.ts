import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/payments auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [membershipResult, keyPaymentResult] = await Promise.all([
    supabase
    .from("payment_submissions")
    .select("id,plan_id,amount_ngn,payment_method,payment_reference,receipt_path,status,admin_note,reviewed_at,membership_id,created_at,plan:membership_plans!payment_submissions_plan_id_fkey(plan_name,plan_code)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100),
    supabase
      .from("access_key_payments")
      .select("id,product_id,amount,payment_method,payment_reference,status,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (membershipResult.error) {
    logSupabaseError("GET /api/me/payments payment_submissions", membershipResult.error);
    return NextResponse.json({ error: "Could not load membership payment history" }, { status: 500 });
  }
  if (keyPaymentResult.error) {
    logSupabaseError("GET /api/me/payments access_key_payments", keyPaymentResult.error);
    return NextResponse.json({ error: "Could not load payment history" }, { status: 500 });
  }

  const membershipPayments = (membershipResult.data ?? []).map((payment) => {
    const plan = Array.isArray(payment.plan) ? payment.plan[0] : payment.plan;
    return {
      ...payment,
      amount_ngn: Number(payment.amount_ngn),
      amount: Number(payment.amount_ngn),
      category: "membership-upgrade",
      plan,
    };
  });

  const keyPayments = keyPaymentResult.data ?? [];
  const productIds = [...new Set(keyPayments.map((payment) => payment.product_id))];
  const { data: products, error: productsError } = productIds.length
    ? await supabase.from("access_products").select("id,name").in("id", productIds)
    : { data: [], error: null };
  if (productsError) {
    logSupabaseError("GET /api/me/payments access_products", productsError);
    return NextResponse.json({ error: "Could not load key payment product names" }, { status: 500 });
  }
  const productNames = new Map((products ?? []).map((product) => [product.id, product.name]));
  const accessKeyPayments = keyPayments.map((payment) => ({
    ...payment,
    amount: Number(payment.amount),
    amount_ngn: Number(payment.amount),
    category: "access-key",
    metadata: { catalogItemName: productNames.get(payment.product_id) ?? "Access key" },
  }));
  const payments = [...membershipPayments, ...accessKeyPayments]
    .sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime())
    .slice(0, 100);

  return NextResponse.json(
    { payments },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
