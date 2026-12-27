import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/tasks auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [tasksResult, submissionsResult] = await Promise.all([
    supabase.from("daily_tasks").select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").eq("is_active", true).order("created_at", { ascending: false }),
    supabase.from("user_task_completions").select("id,task_id,status,reward_credited,completion_date,created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
  ]);
  if (tasksResult.error) {
    logSupabaseError("GET /api/tasks daily_tasks", tasksResult.error);
    return NextResponse.json({ error: "Could not load available tasks" }, { status: 500 });
  }
  if (submissionsResult.error) {
    logSupabaseError("GET /api/tasks user_task_completions", submissionsResult.error);
    return NextResponse.json({ error: "Could not load your task completion records" }, { status: 500 });
  }

  return NextResponse.json({ tasks: tasksResult.data ?? [], submissions: submissionsResult.data ?? [] });
}

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("POST /api/tasks auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Task id is required" }, { status: 400 });
  }

  const taskId = "taskId" in body && typeof body.taskId === "string" ? body.taskId.trim() : "";
  if (!taskId) return NextResponse.json({ error: "Task id is required" }, { status: 400 });
  const { data, error } = await supabase.rpc("submit_task_for_review", { p_task_id: taskId });
  if (error) {
    logSupabaseError("POST /api/tasks submit_task_for_review", error);
    const status = error.message.toLowerCase().includes("already been submitted") ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json({ submission: data }, { status: 201 });
}
