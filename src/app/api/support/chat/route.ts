import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

const HUMAN_REQUEST_REPLY =
  "Your request has been received. A human support agent will respond shortly. You can continue using this chat for the agent's reply.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function keywordAnswer(message: string): string | null {
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const text = normalize(message);
  const matches = (keywords: string[]) =>
    keywords.some((keyword) =>
      (` ${text} `).includes(` ${normalize(keyword)} `),
    );

  if (
    matches([
      "human",
      "agent",
      "representative",
      "speak to someone",
      "talk to someone",
      "talk to a person",
      "real person",
      "contact support",
    ])
  ) {
    return null;
  }

  if (
    matches(["hello", "hi", "hey", "good morning", "good afternoon"])
  ) {
    return "Hello! Welcome to RedPay Support. I can help with earning, withdrawals, upgrades, registration, referrals, and your account. What would you like help with?";
  }

  if (
    matches([
      "sign up",
      "signup",
      "register",
      "registration",
      "create account",
      "join redpay",
    ])
  ) {
    return "To get started, visit the Sign Up page, enter your details, and follow the instructions to create your account. Make sure your information is correct before submitting. If you already have an account, use Log In instead.";
  }

  if (matches(["log out", "logout", "sign out", "signout"])) {
    return "To log out of RedPay, open your account menu or profile settings and select Log Out. Save any changes before leaving your account.";
  }

  if (
    matches([
      "log in",
      "login",
      "sign in",
      "signin",
      "cannot login",
      "cant login",
      "forgot password",
      "password",
    ])
  ) {
    return "Open the Log In page and enter your registered email or username and password. If you forgot your password, use the Forgot Password option to request a reset link. Never share your password or verification codes.";
  }

  if (
    matches([
      "earn",
      "earning",
      "earnings",
      "make money",
      "make income",
      "task",
      "tasks",
      "reward",
      "rewards",
      "tap earn",
    ])
  ) {
    return "You can earn on RedPay through the activities available on your dashboard. Open Tasks or Tap and Earn, review the instructions, and complete eligible activities. Rewards are credited according to the platform's rules.";
  }

  if (
    matches([
      "withdraw",
      "withdrawal",
      "cash out",
      "cashout",
      "withdraw money",
      "withdraw funds",
      "payout",
    ])
  ) {
    return "Open the Withdraw section on your dashboard, enter the amount, and submit your request using your registered payment details. Check the minimum amount, any applicable fees, and the request status shown on the page.";
  }

  if (
    matches([
      "upgrade",
      "upgrading",
      "membership",
      "subscription",
      "premium",
      "plan",
    ])
  ) {
    return "Open the Upgrade section on your dashboard to review available membership plans, benefits, and prices. Select a plan and follow the payment instructions. Membership becomes active after administrator approval.";
  }

  if (
    matches([
      "referral",
      "refer",
      "invite",
      "invitation",
      "referral link",
      "referral code",
    ])
  ) {
    return "Open the Referral section on your dashboard to find your referral link or code. Share it with people you invite. Referral rewards are subject to RedPay's eligibility rules.";
  }

  if (matches(["balance", "wallet", "my money", "account balance"])) {
    return "Open the Wallet section on your dashboard to check your available balance and transaction information.";
  }

  if (
    matches([
      "transaction",
      "transactions",
      "payment history",
      "withdrawal history",
      "history",
    ])
  ) {
    return "Open History on your dashboard to review available transaction records and their statuses.";
  }

  if (
    matches([
      "key",
      "keys",
      "payment",
      "payment proof",
      "bank",
      "transfer",
    ])
  ) {
    return "Use only the official payment instructions and accounts shown inside RedPay. Submit payment proof on the relevant page and wait for administrator verification. Never send money to an account shared by an unverified person.";
  }

  if (
    matches(["profile", "change name", "edit details", "update account"])
  ) {
    return "Open your Profile or Account Settings section to review and update the account information available to you.";
  }

  if (matches(["thank you", "thanks", "thank"])) {
    return "You're welcome! Is there anything else you'd like to know about RedPay?";
  }

  if (matches(["help", "support", "what can you do"])) {
    return "I'm RedPay's virtual support assistant. I can help with signing up, logging in or out, earning, withdrawals, upgrades, referrals, wallet balances, and transactions. What do you need help with?";
  }

  return "Thanks for contacting RedPay Support! I can help with earning, withdrawals, upgrades, sign up, login, logout, referrals, wallet balances, and transactions. Please rephrase your question or tell me which topic you need help with.";
}

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    if (authError) {
      logSupabaseError("POST /api/support/chat auth.getUser", authError);
    }

    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  if (!isRecord(body)) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";

  if (!message) {
    return NextResponse.json(
      { error: "Message is required" },
      { status: 400 },
    );
  }

  const { data: conversations, error: conversationsError } = await supabase
    .from("support_conversations")
    .select("id, status, needs_human")
    .eq("user_id", user.id)
    .neq("status", "closed")
    .neq("status", "resolved")
    .order("created_at", { ascending: false })
    .limit(1);

  if (conversationsError) {
    logSupabaseError(
      "POST /api/support/chat read support_conversations",
      conversationsError,
    );

    return NextResponse.json(
      { error: "Could not load your support conversation" },
      { status: 500 },
    );
  }

  let conversation = conversations?.[0];

  if (!conversation) {
    const { data, error } = await supabase
      .from("support_conversations")
      .insert({ user_id: user.id })
      .select("id, status, needs_human")
      .single();

    if (error) {
      logSupabaseError(
        "POST /api/support/chat insert support_conversations",
        error,
      );

      return NextResponse.json(
        { error: "Could not start a support conversation" },
        { status: 500 },
      );
    }

    conversation = data;
  }

  const { data: savedUserMessage, error: userMessageError } = await supabase
    .from("support_messages")
    .insert({
      conversation_id: conversation.id,
      sender_id: user.id,
      role: "user",
      sender_role: "user",
      body: message,
    })
    .select()
    .single();

  if (userMessageError) {
    logSupabaseError(
      "POST /api/support/chat insert user support_messages",
      userMessageError,
    );

    return NextResponse.json(
      { error: "Could not save your message" },
      { status: 500 },
    );
  }

  if (conversation.status === "human-responding") {
    return NextResponse.json({
      userId: user.id,
      conversationId: conversation.id,
      userMessage: savedUserMessage,
      assistantMessage: null,
      reply: null,
      escalation: false,
      humanMode: true,
    });
  }

  const answer = keywordAnswer(message);
  const escalation = answer === null;
  const reply = answer ?? HUMAN_REQUEST_REPLY;

  const { data: assistantMessage, error: assistantError } = await supabase.rpc(
    "support_add_ai_message",
    {
      p_conversation_id: conversation.id,
      p_body: reply,
      p_escalation: escalation,
    },
  );

  if (assistantError) {
    logSupabaseError(
      "POST /api/support/chat support_add_ai_message",
      assistantError,
    );

    return NextResponse.json(
      {
        error: "Your message was received, but the response could not be saved.",
      },
      { status: 500 },
    );
  }

  if (isRecord(assistantMessage) && assistantMessage.humanMode === true) {
    return NextResponse.json({
      userId: user.id,
      conversationId: conversation.id,
      userMessage: savedUserMessage,
      assistantMessage: null,
      reply: null,
      escalation: false,
      humanMode: true,
    });
  }

  return NextResponse.json({
    userId: user.id,
    conversationId: conversation.id,
    userMessage: savedUserMessage,
    assistantMessage,
    reply,
    escalation,
    humanMode: false,
  });
}
