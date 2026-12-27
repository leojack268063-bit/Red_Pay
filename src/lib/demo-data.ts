export const demoUser = {
  name: "Leo Jack",
  location: "Benue State",
  initials: "LJ",
  username: "leo.jack",
  referralCode: "LJ84XXXX",
};

export const membershipPlans = [
  { name: "Starter", price: 15000, limit: 50000, color: "emerald", benefits: ["Basic task access", "Standard account support", "Standard withdrawal processing"] },
  { name: "Bronze", price: 20000, limit: 120000, color: "amber", benefits: ["Faster reward review", "Enhanced task access", "Standard withdrawal processing"] },
  { name: "Silver", price: 35000, limit: 250000, color: "sky", benefits: ["Priority tasks", "Enhanced account features", "Priority support"] },
  { name: "Gold", price: 40000, limit: 500000, color: "yellow", benefits: ["Double eligible video rewards", "Premium task access", "Priority support"] },
];

export const accessProducts = [
  { name: "Basic Key", price: 6200, validity: "30 days" },
  { name: "Standard Key", price: 9400, validity: "45 days" },
  { name: "Premium Key", price: 14900, validity: "60 days" },
  { name: "Gold Key", price: 25600, validity: "90 days" },
  { name: "Diamond Key", price: 0, validity: "Admin configured" },
];

export const tasks = [
  { id: "refer", title: "Refer 2 members today", description: "Both friends must register with your referral code.", reward: 3000, action: "Invite 2 Friends", icon: "users" },
  { id: "checkin", title: "Daily check-in", description: "Open your wallet and confirm you are here.", reward: 700, action: "Claim ₦700", icon: "calendar" },
  { id: "share", title: "Share your invite link", description: "Share your referral link on WhatsApp or X.", reward: 800, action: "Share Invite Link", icon: "share" },
  { id: "tip", title: "Read today's money tip", description: "Save 20% of every reward before you spend.", reward: 600, action: "Read and Claim", icon: "book" },
  { id: "profile", title: "Confirm your profile details", description: "Make sure your name and account information are correct.", reward: 900, action: "Verify Profile", icon: "badge" },
  { id: "telegram", title: "Join our Telegram channel", description: "Get updates and announcements first.", reward: 1200, action: "Join Telegram", icon: "send" },
  { id: "whatsapp", title: "Follow our WhatsApp channel", description: "Never miss a new reward.", reward: 1200, action: "Follow Channel", icon: "message" },
  { id: "rate", title: "Rate your experience", description: "Tell us how the app is working for you.", reward: 1100, action: "Rate Now", icon: "star" },
];
