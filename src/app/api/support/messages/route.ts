import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return privateJson({ error: "Supabase is not configured" }, 503);
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return privateJson({ error: "Authentication required" }, 401);
  const { data: conversations, error: conversationsError } = await supabase
    .from("support_conversations")
    .select("id,user_id,status,needs_human")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1);
  if (conversationsError) { logSupabaseError("GET /api/support/messages support_conversations", conversationsError); return privateJson({ error: "Could not load your support conversation" }, 500); }
  const conversation = conversations?.[0] ?? null;
  if (!conversation) return privateJson({ userId: user.id, conversation: null, messages: [] });
  if (conversation.user_id !== user.id) {
    return privateJson({ error: "Conversation ownership verification failed" }, 403);
  }

  const { data: messages, error: messagesError } = await supabase
    .from("support_messages")
    .select("id,conversation_id,sender_id,role,sender_role,body,created_at")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: true });
  if (messagesError) { logSupabaseError("GET /api/support/messages support_messages", messagesError); return privateJson({ error: "Could not load your support messages" }, 500); }
  return privateJson({
    userId: user.id,
    conversation: {
      id: conversation.id,
      status: conversation.status,
      needs_human: conversation.needs_human,
    },
    messages: messages ?? [],
  });
}

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  if (!supabase) return privateJson({ error: "Supabase is not configured" }, 503);
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return privateJson({ error: "Authentication required" }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ error: "Invalid support message request" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return privateJson({ error: "Conversation and message are required" }, 400);
  }

  const values = body as Record<string, unknown>;
  const conversationId = typeof values.conversationId === "string" ? values.conversationId : "";
  const message = typeof values.message === "string" ? values.message.trim().slice(0, 2000) : "";
  if (!conversationId || !message) return privateJson({ error: "Conversation and message are required" }, 400);
  const { data: conversation, error: conversationError } = await supabase.from("support_conversations").select("id").eq("id", conversationId).eq("user_id", user.id).maybeSingle();
  if (conversationError) { logSupabaseError("POST /api/support/messages support_conversations", conversationError); return privateJson({ error: "Could not verify this support conversation" }, 500); }
  if (!conversation) return privateJson({ error: "Conversation not found" }, 404);
  const { error } = await supabase.from("support_messages").insert({ conversation_id: conversationId, sender_id: user.id, role: "user", sender_role: "user", body: message });
  if (error) { logSupabaseError("POST /api/support/messages insert support_messages", error); return privateJson({ error: "Could not send this support message" }, 500); }
  return privateJson({ sent: true });
}
