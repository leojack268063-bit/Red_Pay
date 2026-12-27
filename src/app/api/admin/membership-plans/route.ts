import { NextRequest, NextResponse } from "next/server";
import { getAdminApiAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

const planColumns = "id,plan_code,plan_name,description,price_ngn,duration_days,benefits,is_active,sort_order,created_at,updated_at";
const planCodePattern = /^[A-Z0-9_-]{2,32}$/;

export async function GET() {
  const access = await getAdminApiAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });

  const { data, error } = await access.service
    .from("membership_plans")
    .select(planColumns)
    .order("sort_order", { ascending: true })
    .order("price_ngn", { ascending: true });
  if (error) {
    logSupabaseError("GET /api/admin/membership-plans membership_plans", error);
    return NextResponse.json({ error: "Could not load membership plans" }, { status: 500 });
  }

  return NextResponse.json({ plans: data ?? [] });
}

export async function POST(request: NextRequest) {
  const access = await getAdminApiAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });

  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Invalid plan request" }, { status: 400 });

  const plan = parsePlan(body);
  if (!plan) {
    return NextResponse.json({
      error: "Enter a plan code, name, non-negative price, positive duration, and valid sort order",
    }, { status: 400 });
  }

  const { data, error } = await access.service
    .from("membership_plans")
    .insert({ ...plan, is_active: true })
    .select(planColumns)
    .single();
  if (error) {
    logSupabaseError("POST /api/admin/membership-plans insert membership_plans", error);
    const status = error.code === "23505" ? 409 : error.code === "42501" ? 403 : 500;
    return NextResponse.json({
      error: "Could not create membership plan",
      detail: error.message,
      code: error.code,
    }, { status });
  }

  return NextResponse.json({ plan: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminApiAccess();
  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const body = await readBody(request);
  if (!body) {
    return NextResponse.json(
      { error: "Invalid plan update request" },
      { status: 400 },
    );
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json(
      { error: "Membership plan ID is required" },
      { status: 400 },
    );
  }

  const updates: Record<string, unknown> = {};
  if (body.plan_code !== undefined) {
    if (typeof body.plan_code !== "string" || !planCodePattern.test(body.plan_code.trim().toUpperCase())) {
      return NextResponse.json({ error: "Enter a valid plan code" }, { status: 400 });
    }
    updates.plan_code = body.plan_code.trim().toUpperCase();
  }
  if (body.plan_name !== undefined) {
    if (typeof body.plan_name !== "string" || !body.plan_name.trim()) {
      return NextResponse.json({ error: "Enter a valid plan name" }, { status: 400 });
    }
    updates.plan_name = body.plan_name.trim();
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string") {
      return NextResponse.json({ error: "Enter a valid description" }, { status: 400 });
    }
    updates.description = body.description.trim();
  }
  if (body.price_ngn !== undefined) {
    if (!isNonNegativeNumber(body.price_ngn)) {
      return NextResponse.json({ error: "Enter a valid plan price" }, { status: 400 });
    }
    updates.price_ngn = body.price_ngn;
  }
  if (body.duration_days !== undefined) {
    if (!isPositiveInteger(body.duration_days)) {
      return NextResponse.json({ error: "Duration must be a positive number of days" }, { status: 400 });
    }
    updates.duration_days = body.duration_days;
  }
  if (body.benefits !== undefined) {
    const benefits = parseBenefits(body.benefits);
    if (!benefits) {
      return NextResponse.json({ error: "Enter valid plan benefits" }, { status: 400 });
    }
    updates.benefits = benefits;
  }
  if (body.sort_order !== undefined) {
    if (!Number.isInteger(body.sort_order)) {
      return NextResponse.json({ error: "Sort order must be a whole number" }, { status: 400 });
    }
    updates.sort_order = body.sort_order;
  }
  if (body.is_active !== undefined) {
    if (typeof body.is_active !== "boolean") {
      return NextResponse.json({ error: "Invalid active status" }, { status: 400 });
    }
    updates.is_active = body.is_active;
  }
  if (!Object.keys(updates).length) {
    return NextResponse.json(
      { error: "No valid changes were provided" },
      { status: 400 },
    );
  }

  const { data, error } = await access.service
    .from("membership_plans")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(planColumns)
    .maybeSingle();
  if (error) {
    logSupabaseError("PATCH /api/admin/membership-plans update membership_plans", error);
    const status = error.code === "23505" ? 409 : error.code === "42501" ? 403 : 500;
    return NextResponse.json({
      error: error.code === "23505"
        ? "A membership plan with this code already exists."
        : error.code === "42501"
          ? "You do not have permission to update membership plans."
          : "Could not update membership plan.",
      detail: error.message,
      code: error.code,
      hint: error.hint,
      details: error.details,
    }, { status });
  }
  if (!data) {
    return NextResponse.json(
      { error: "Membership plan not found or no longer accessible." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    success: true,
    message: "Membership plan updated successfully",
    plan: data,
  });
}

export async function DELETE(request: NextRequest) {
  const access = await getAdminApiAccess();
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Plan id is required" }, { status: 400 });

  const { data, error } = await access.service
    .from("membership_plans")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id,is_active")
    .maybeSingle();
  if (error) {
    logSupabaseError("DELETE /api/admin/membership-plans deactivate membership_plans", error);
    return NextResponse.json({ error: "Could not deactivate membership plan" }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Membership plan not found" }, { status: 404 });

  return NextResponse.json({ deleted: true });
}

async function readBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? body as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function parsePlan(body: Record<string, unknown>) {
  const planCode = typeof body.plan_code === "string" ? body.plan_code.trim().toUpperCase() : "";
  const planName = typeof body.plan_name === "string" ? body.plan_name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const price = body.price_ngn;
  const durationDays = body.duration_days;
  const sortOrder = body.sort_order ?? 0;
  const benefits = parseBenefits(body.benefits);
  if (
    !planCodePattern.test(planCode) ||
    !planName ||
    !isNonNegativeNumber(price) ||
    !isPositiveInteger(durationDays) ||
    !Number.isInteger(sortOrder) ||
    !benefits
  ) return null;

  return {
    plan_code: planCode,
    plan_name: planName,
    description,
    price_ngn: price,
    duration_days: durationDays,
    benefits,
    sort_order: sortOrder,
  };
}

function parseBenefits(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) return null;
  return value.map((item) => item.trim()).filter(Boolean);
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}
