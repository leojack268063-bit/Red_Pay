export type GeneralSettings = {
  platformName: string;
  supportEmail: string;
  supportWhatsappLink: string;
  supportTelegramLink: string;
  referralReward: number;
  withdrawalFeePercent: number;
  minimumWithdrawal: number;
  processingTime: string;
  tapEarnEnabled: boolean;
  tapEarnRewardAmount: number;
  tapEarnIntervalHours: number;
  tapEarnIntervalMinutes: number;
  tapEarnDailyLimit: number;
};

export const DEFAULT_GENERAL_SETTINGS: GeneralSettings = {
  platformName: "RedPay",
  supportEmail: "support@redpay.app",
  supportWhatsappLink: "",
  supportTelegramLink: "",
  referralReward: 5200,
  withdrawalFeePercent: 10,
  minimumWithdrawal: 1000,
  processingTime: "1-2 business days",
  tapEarnEnabled: false,
  tapEarnRewardAmount: 500,
  tapEarnIntervalHours: 1,
  tapEarnIntervalMinutes: 0,
  tapEarnDailyLimit: 1,
};
