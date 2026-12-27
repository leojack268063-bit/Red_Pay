import { NextResponse } from "next/server";
import { createServiceSupabase, createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

type ReferralReward = {
  referral_id: string;
  reward_amount: number | string;
  status: string;
};

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("GET /api/me/referrals auth.getUser", authError);
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Referral service is not configured" }, { status: 503 });

  const [profileResult, referralsResult, settingsResult] = await Promise.all([
    supabase.from("profiles").select("referral_code").eq("id", user.id).maybeSingle(),
    supabase
      .from("referrals")
      .select("id,referred_user_id,status,registered_at,qualified_at,created_at")
      .eq("referrer_id", user.id)
      .order("created_at", { ascending: false }),
    service
      .from("app_settings")
      .select("setting_value")
      .eq("setting_key", "general")
      .maybeSingle(),
  ]);

  if (profileResult.error) logSupabaseError("GET /api/me/referrals profiles", profileResult.error);
  if (referralsResult.error) logSupabaseError("GET /api/me/referrals referrals", referralsResult.error);
  if (settingsResult.error) logSupabaseError("GET /api/me/referrals app_settings", settingsResult.error);

  if (profileResult.error || referralsResult.error) {
    return NextResponse.json({ error: "Could not load referral records" }, { status: 500 });
  }

  const referrals = referralsResult.data ?? [];

  let rewards: ReferralReward[] = [];
  let referredUsers = new Map<string, { full_name: string | null; username: string | null }>();

  if (referrals.length) {
    const referralIds = referrals.map((referral) => referral.id);
    const referredUserIds = [...new Set(referrals
      .map((referral) => referral.referred_user_id)
      .filter((id): id is string => Boolean(id)))];
    const [rewardsResult, referredUsersResult] = await Promise.all([
      service
        .from("referral_rewards")
        .select("referral_id,reward_amount,status")
        .eq("referrer_id", user.id)
        .in("referral_id", referralIds),
      referredUserIds.length
        ? service.from("profiles").select("id,full_name,username").in("id", referredUserIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (rewardsResult.error) {
      logSupabaseError("GET /api/me/referrals referral_rewards", rewardsResult.error);
      return NextResponse.json({ error: "Could not load referral rewards" }, { status: 500 });
    }
    if (referredUsersResult.error) {
      logSupabaseError("GET /api/me/referrals referred profiles", referredUsersResult.error);
      return NextResponse.json({ error: "Could not load referred user details" }, { status: 500 });
    }

    rewards = (rewardsResult.data ?? []) as ReferralReward[];
    referredUsers = new Map(
      (referredUsersResult.data ?? []).map((referredUser) => [
        referredUser.id,
        { full_name: referredUser.full_name, username: referredUser.username },
      ])
    );
  }

  const rewardsByReferral = new Map<string, ReferralReward[]>();
  for (const reward of rewards) {
    const existing = rewardsByReferral.get(reward.referral_id) ?? [];
    existing.push(reward);
    rewardsByReferral.set(reward.referral_id, existing);
  }

  const formattedReferrals = referrals.map((referral) => {
    const referralRewards = rewardsByReferral.get(referral.id) ?? [];
    const rewardStatuses = referralRewards.map((reward) => reward.status.toLowerCase());
    const rewardStatus = rewardStatuses.includes("pending")
      ? "pending"
      : rewardStatuses.includes("approved")
        ? "approved"
        : rewardStatuses.includes("credited")
          ? "credited"
          : rewardStatuses[0] ?? "not_issued";

    return {
      id: referral.id,
      status: referral.status,
      registered_at: referral.registered_at,
      qualified_at: referral.qualified_at,
      referred_user: referredUsers.get(referral.referred_user_id) ?? null,
      reward_status: rewardStatus,
      reward: referralRewards.length
        ? referralRewards.reduce((total, reward) => total + Number(reward.reward_amount), 0)
        : null,
    };
  });

  const qualifiedStatuses = new Set(["qualified", "rewarded"]);
  const pendingStatuses = new Set(["pending", "registered"]);
  const approvedRewards = rewards.filter((reward) => ["approved", "credited"].includes(reward.status.toLowerCase()));
  const settings = settingsResult.data?.setting_value;
  const settingsObject = settings && typeof settings === "object" && !Array.isArray(settings)
    ? settings as { referralReward?: number | string }
    : null;
  const rewardValue = settingsObject?.referralReward;
  const parsedReward = rewardValue == null ? Number.NaN : Number(rewardValue);
  const rewardPerReferral = Number.isFinite(parsedReward) && parsedReward >= 0 ? parsedReward : null;
  const settingsError = settingsResult.error
    ? "Referral reward settings are temporarily unavailable."
    : rewardPerReferral === null
      ? "A referral reward amount has not been configured."
      : null;

  return NextResponse.json({
    referralCode: profileResult.data?.referral_code ?? null,
    referrals: formattedReferrals,
    totalCount: referrals.length,
    pendingCount: referrals.filter((referral) => pendingStatuses.has(referral.status.toLowerCase())).length,
    qualifiedCount: referrals.filter((referral) =>
      referral.qualified_at !== null || qualifiedStatuses.has(referral.status.toLowerCase())
    ).length,
    successfulCount: referrals.filter((referral) =>
      referral.qualified_at !== null || qualifiedStatuses.has(referral.status.toLowerCase())
    ).length,
    approvedRewardCount: approvedRewards.length,
    earnings: approvedRewards.reduce((total, reward) => total + Number(reward.reward_amount), 0),
    rewardPerReferral,
    settingsError,
  });
}
