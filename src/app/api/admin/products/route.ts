import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const { data, error } = await access.supabase.from("access_products").select("*").order("created_at", { ascending: false });
  if (error) logSupabaseError("GET /api/admin/products access_products", error);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ products: data ?? [] });
}

export async function POST(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const body = await request.json();
  if (!body.name) return NextResponse.json({ error: "Product name is required" }, { status: 400 });
  const { data, error } = await access.supabase.from("access_products").insert({
    name: body.name,
    price: Number(body.price) || null,
    validity: body.validity,
    uses: Number(body.uses) || 1,
    description: body.description,
    active: body.active !== false,
  }).select().single();
  if (error) { logSupabaseError("POST /api/admin/products insert access_products", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  return NextResponse.json({ product: data });
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const body = await request.json();
  const updates: Record<string, unknown> = {};
  if (body.name) updates.name = body.name;
  if (body.price !== undefined) updates.price = body.price === null ? null : Number(body.price);
  if (body.validity) updates.validity = body.validity;
  if (body.uses !== undefined) updates.uses = Number(body.uses);
  if (body.description !== undefined) updates.description = body.description;
  if (typeof body.active === "boolean") updates.active = body.active;
  const { data, error } = await access.supabase.from("access_products").update(updates).eq("id", body.id).select().single();
  if (error) { logSupabaseError("PATCH /api/admin/products update access_products", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  return NextResponse.json({ product: data });
}

export async function DELETE(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
  const { error } = await access.supabase.from("access_products").update({ active: false }).eq("id", id);
  if (error) { logSupabaseError("DELETE /api/admin/products deactivate access_products", error); return NextResponse.json({ error: error.message }, { status: 500 }); }
  return NextResponse.json({ deleted: true });
}
