import { NextRequest, NextResponse } from "next/server";
import { getAdminDatabaseAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const [tasksResult, submissionsResult] = await Promise.all([
    access.supabase.from("daily_tasks").select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").order("created_at", { ascending: false }),
    access.supabase.from("user_task_completions").select("*").eq("status", "pending").order("created_at", { ascending: true }),
  ]);
  if (tasksResult.error) logSupabaseError("GET /api/admin/tasks daily_tasks", tasksResult.error);
  if (submissionsResult.error) logSupabaseError("GET /api/admin/tasks user_task_completions", submissionsResult.error);
  if (tasksResult.error || submissionsResult.error) {
    return NextResponse.json({ error: "Could not load tasks and submissions" }, { status: 500 });
  }

  const userIds = [...new Set((submissionsResult.data ?? []).map((item) => item.user_id))];
  const profilesResult = userIds.length
    ? await access.supabase.from("profiles").select("id,full_name,username").in("id", userIds)
    : { data: [], error: null };
  if (profilesResult.error) logSupabaseError("GET /api/admin/tasks profiles", profilesResult.error);
  if (profilesResult.error) {
    return NextResponse.json({ error: "Could not load task submitter profiles" }, { status: 500 });
  }

  const profilesById = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));
  const submissions = (submissionsResult.data ?? []).map((item) => ({
    ...item,
    profile: profilesById.get(item.user_id) ?? null,
  }));
  return NextResponse.json({ tasks: tasksResult.data ?? [], submissions });
}

export async function POST(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const body = await request.json();
  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();
  const reward = Number(body.reward);
  if (!title || !Number.isFinite(reward) || reward < 0) {
    return NextResponse.json({ error: "A task title and non-negative reward are required" }, { status: 400 });
  }

  const { data, error } = await access.supabase.from("daily_tasks").insert({
    title,
    description,
    reward_amount: reward,
    is_active: true,
  }).select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").single();
  if (error) {
    logSupabaseError("POST /api/admin/tasks insert daily_tasks", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ task: data });
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const body = await request.json();
  if (body.completionId) {
    const decision = String(body.decision ?? "");
    const { data, error } = await access.supabase.rpc("review_task_completion", {
      p_completion_id: String(body.completionId),
      p_decision: decision,
    });
    if (error) {
      logSupabaseError("PATCH /api/admin/tasks review_task_completion", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ submission: data });
  }

  const id = String(body.id ?? "");
  const updates: Record<string, unknown> = {};
  if (typeof body.is_active === "boolean") updates.is_active = body.is_active;
  if (typeof body.title === "string" && body.title.trim()) updates.title = body.title.trim();
  if (typeof body.description === "string") updates.description = body.description.trim() || null;
  if (body.reward !== undefined && Number.isFinite(Number(body.reward)) && Number(body.reward) >= 0) {
    updates.reward_amount = Number(body.reward);
  }
  if (!id || !Object.keys(updates).length) {
    return NextResponse.json({ error: "A task id and valid changes are required" }, { status: 400 });
  }

  const { data, error } = await access.supabase.from("daily_tasks").update(updates).eq("id", id)
    .select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").single();
  if (error) {
    logSupabaseError("PATCH /api/admin/tasks update daily_tasks", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ task: data });
}

export async function DELETE(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Task id is required" }, { status: 400 });

  const { data, error } = await access.supabase.from("daily_tasks").update({ is_active: false }).eq("id", id)
    .select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").single();
  if (error) {
    logSupabaseError("DELETE /api/admin/tasks deactivate daily_tasks", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ task: data });
}
