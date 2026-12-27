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
  if (authError || !user) {
    if (authError) logSupabaseError("POST /api/withdrawals/fee-proof auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const form = await request.formData();
  const withdrawalId = String(form.get("withdrawalId") ?? "");
  const file = form.get("proof");
  if (!withdrawalId || !(file instanceof File)) {
    return NextResponse.json({ error: "Withdrawal and a payment receipt are required" }, { status: 400 });
  }
  if (file.size > maxReceiptSize) {
    return NextResponse.json({ error: "Upload a screenshot or PDF smaller than 5 MB" }, { status: 400 });
  }
  if (!allowedReceiptTypes.has(file.type)) {
    return NextResponse.json({ error: "Only JPEG, PNG, WebP images and PDF files are accepted" }, { status: 400 });
  }

  const { data: withdrawal, error: withdrawalError } = await supabase.from("withdrawal_requests").select("id").eq("id", withdrawalId).eq("user_id", user.id).maybeSingle();
  if (withdrawalError) {
    logSupabaseError("POST /api/withdrawals/fee-proof withdrawal_requests", withdrawalError);
    return NextResponse.json({ error: withdrawalError.message }, { status: 500 });
  }
  if (!withdrawal) return NextResponse.json({ error: "Withdrawal not found" }, { status: 404 });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Payment service is not configured" }, { status: 503 });

  const extension = file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  const path = `${user.id}/fees/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await service.storage.from(receiptBucket).upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
  if (uploadError) {
    logSupabaseError("POST /api/withdrawals/fee-proof upload payment proof", uploadError);
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }
  const { error } = await supabase.from("withdrawal_fee_proofs").insert({ withdrawal_id: withdrawalId, proof_url: path });
  if (error) {
    logSupabaseError("POST /api/withdrawals/fee-proof insert withdrawal_fee_proofs", error);
    const { error: cleanupError } = await service.storage.from(receiptBucket).remove([path]);
    if (cleanupError) logSupabaseError("POST /api/withdrawals/fee-proof cleanup uploaded proof", cleanupError);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ uploaded: true });
}
