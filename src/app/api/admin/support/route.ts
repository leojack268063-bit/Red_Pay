import { NextRequest, NextResponse } from "next/server";
import { getAdminApiAccess } from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function GET(request: NextRequest) {
  const access = await getAdminApiAccess();
  if (!access.authorized) {
    return privateJson({ error: access.message }, access.status);
  }

  if (request.nextUrl.searchParams.get("summary") === "1") {
    const { count, error } = await access.service
      .from("support_conversations")
      .select("id", { count: "exact", head: true })
      .eq("needs_human", true)
      .eq("status", "needs-human");

    if (error) {
      logSupabaseError("GET /api/admin/support pending human request count", error);
      return privateJson({ error: "Could not load pending support requests" }, 500);
    }

    return privateJson({ pendingHumanCount: count ?? 0 });
  }

  const conversationId = request.nextUrl.searchParams.get("conversationId");
  if (conversationId) {
    if (!uuidPattern.test(conversationId)) {
      return privateJson({ error: "Invalid conversation ID" }, 400);
    }

    const { data: messages, error } = await access.service
      .from("support_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (error) {
      logSupabaseError("GET /api/admin/support support_messages", error);
      return privateJson({ error: "Could not load conversation messages" }, 500);
    }

    return privateJson({ messages: messages ?? [] });
  }

  const [conversationsResult, pendingResult] = await Promise.all([
    access.service
      .from("support_conversations")
      .select("*, profiles:user_id(full_name,username)")
      .order("updated_at", { ascending: false }),
    access.service
      .from("support_conversations")
      .select("id", { count: "exact", head: true })
      .eq("needs_human", true)
      .eq("status", "needs-human"),
  ]);

  if (conversationsResult.error) {
    logSupabaseError("GET /api/admin/support support_conversations", conversationsResult.error);
    return privateJson({ error: "Could not load support conversations" }, 500);
  }
  if (pendingResult.error) {
    logSupabaseError("GET /api/admin/support pending human request count", pendingResult.error);
    return privateJson({ error: "Could not load pending support requests" }, 500);
  }

  const conversations = [...(conversationsResult.data ?? [])].sort((left, right) => {
    const leftPending = left.needs_human && left.status === "needs-human" ? 1 : 0;
    const rightPending = right.needs_human && right.status === "needs-human" ? 1 : 0;
    return rightPending - leftPending
      || new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime();
  });

  return privateJson({
    conversations,
    pendingHumanCount: pendingResult.count ?? 0,
  });
}

export async function POST(request: NextRequest) {
  const access = await getAdminApiAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid support reply request" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Conversation and message are required" }, { status: 400 });
  }
  const values = body as Record<string, unknown>;
  const conversationId = typeof values.conversationId === "string" ? values.conversationId : "";
  const message = typeof values.message === "string" ? values.message.trim().slice(0, 2000) : "";
  if (!uuidPattern.test(conversationId) || !message) {
    return NextResponse.json({ error: "Conversation and message are required" }, { status: 400 });
  }

  const { data: conversation, error: conversationReadError } = await access.service
    .from("support_conversations")
    .select("id,status")
    .eq("id", conversationId)
    .maybeSingle();
  if (conversationReadError) {
    logSupabaseError("POST /api/admin/support read support_conversations", conversationReadError);
    return NextResponse.json({ error: "Could not load this support conversation" }, { status: 500 });
  }
  if (!conversation) {
    return NextResponse.json({ error: "Support conversation not found" }, { status: 404 });
  }
  if (conversation.status === "resolved" || conversation.status === "closed") {
    return NextResponse.json({ error: "This support conversation has been resolved" }, { status: 409 });
  }

  const { data: savedMessage, error: messageError } = await access.service
    .from("support_messages")
    .insert({
      conversation_id: conversationId,
      sender_id: access.user.id,
      role: "assistant",
      sender_role: "human",
      body: message,
    })
    .select("*")
    .single();
  if (messageError) {
    logSupabaseError("POST /api/admin/support insert support_messages", messageError);
    return NextResponse.json({ error: "Could not send your reply" }, { status: 500 });
  }

  const { error: updateError } = await access.service
    .from("support_conversations")
    .update({
      status: "human-responding",
      needs_human: true,
      assigned_admin_id: access.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", conversationId);
  if (updateError) {
    logSupabaseError("POST /api/admin/support update support_conversations", updateError);
    return NextResponse.json({
      sent: true,
      warning: "Reply saved, but conversation assignment could not be updated.",
      message: savedMessage,
    });
  }

  return NextResponse.json({ sent: true, message: savedMessage });
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminApiAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid support conversation update" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Conversation ID and resolve action are required" }, { status: 400 });
  }
  const values = body as Record<string, unknown>;
  if (values.action !== "resolve" || typeof values.conversationId !== "string" || !uuidPattern.test(values.conversationId)) {
    return NextResponse.json({ error: "Conversation ID and resolve action are required" }, { status: 400 });
  }

  const conversationId = values.conversationId;
  const { data, error } = await access.service
    .from("support_conversations")
    .delete()
    .eq("id", values.conversationId)
    .select("id")
    .maybeSingle();

  if (error) {
    logSupabaseError("PATCH /api/admin/support delete resolved conversation", error);
    return NextResponse.json({ error: "Could not delete this support conversation" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Support conversation not found" }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    deleted: true,
    conversationId,
  });
}
