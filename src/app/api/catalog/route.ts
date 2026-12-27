import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/catalog auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [productsResult, plansResult, settingsResult] = await Promise.all([
    supabase.from("access_products").select("id,name,price,validity,uses,description").eq("active", true).order("price"),
    supabase.from("membership_plans").select("id,plan_code,plan_name,description,price_ngn,duration_days,benefits,is_active,sort_order").eq("is_active", true).order("sort_order").order("price_ngn"),
    supabase.rpc("get_public_settings"),
  ]);
  if (productsResult.error) logSupabaseError("GET /api/catalog access_products", productsResult.error);
  if (plansResult.error) logSupabaseError("GET /api/catalog membership_plans", plansResult.error);
  if (settingsResult.error) logSupabaseError("GET /api/catalog get_public_settings", settingsResult.error);
  if (plansResult.error) {
    return NextResponse.json({
      error: "Could not load membership plans",
      detail: plansResult.error.message,
      code: plansResult.error.code,
    }, { status: 500 });
  }

  return NextResponse.json({
    products: productsResult.data ?? [],
    plans: plansResult.data ?? [],
    settings: settingsResult.data ?? {},
    errors: { 
      ...(productsResult.error ? { products: "Could not load key products" } : {}),
      ...(settingsResult.error
        ? { settings: settingsResult.error.message }
        : {}),
    },
  });
}
