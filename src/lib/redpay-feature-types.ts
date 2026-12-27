export type RedPayVideo = {
  id: string;
  title: string;
  description: string | null;
  video_path: string;
  thumbnail_path: string | null;
  is_published: boolean;
  sort_order: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type InvestmentPlan = {
  id: string;
  name: string;
  description: string | null;
  investment_amount_ngn: number | string;
  projected_return_percent: number | string;
  duration_days: number;
  risk_disclosure: string | null;
  is_active: boolean;
  sort_order: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type InvestmentOrder = {
  id: string;
  user_id: string;
  plan_id: string;
  request_token: string;
  plan_name: string;
  principal_ngn: number | string;
  projected_return_percent: number | string;
  duration_days: number;
  projected_return_ngn: number | string;
  projected_total_ngn: number | string;
  payment_proof_path: string | null;
  payment_reference: string | null;
  status: "awaiting_payment" | "payment_submitted" | "active" | "rejected" | "completed" | "cancelled" | string;
  starts_at: string | null;
  matures_at: string | null;
  actual_return_ngn: number | string | null;
  settled_at: string | null;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type SpinSettings = {
  id: string | number | boolean;
  standard_spins: number;
  reset_hours: number;
  is_enabled: boolean;
  updated_by: string | null;
  updated_at: string;
};

export type SpinOption = {
  id: string;
  label: string;
  outcome_type: "cash" | "extra_spins" | "no_prize";
  cash_amount_ngn: number | string;
  extra_spins: number;
  weight: number | string;
  color: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type SpinUserState = {
  user_id: string;
  window_started_at: string;
  standard_spins_used: number;
  bonus_spins: number;
  updated_at: string;
};

export type SpinHistoryEntry = {
  id: string;
  user_id: string;
  request_token: string;
  option_id: string | null;
  outcome_label: string;
  outcome_type: "cash" | "extra_spins" | "no_prize" | string;
  cash_amount_ngn: number | string;
  extra_spins: number;
  used_bonus_spin: boolean;
  created_at: string;
};

export const formatNgn = (value: number | string | null | undefined) =>
  `₦${Number(value ?? 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const validInvestmentPlan = (plan: InvestmentPlan) =>
  plan.is_active &&
  Number(plan.investment_amount_ngn) > 0 &&
  Number(plan.projected_return_percent) >= 0 &&
  Number.isInteger(Number(plan.duration_days)) &&
  Number(plan.duration_days) > 0;
