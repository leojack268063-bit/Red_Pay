"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_GENERAL_SETTINGS, type GeneralSettings } from "@/lib/admin/settings";

type Account = {
  id: string;
  account_name: string;
  bank_name: string;
  account_number: string;
  payment_purpose: string;
  is_active: boolean;
};

type GeneralSettingsDraft = {
  platformName: string;
  supportEmail: string;
  supportWhatsappLink: string;
  supportTelegramLink: string;
  referralReward: string;
  withdrawalFeePercent: string;
  minimumWithdrawal: string;
  processingTime: string;
  tapEarnEnabled: boolean;
  tapEarnRewardAmount: string;
  tapEarnIntervalHours: string;
  tapEarnIntervalMinutes: string;
  tapEarnDailyLimit: string;
};

const initialAccountForm = {
  accountName: "",
  bankName: "",
  accountNumber: "",
  paymentPurpose: "Key payment",
};

function toDraft(settings: GeneralSettings): GeneralSettingsDraft {
  return {
    platformName: settings.platformName,
    supportEmail: settings.supportEmail,
    supportWhatsappLink: settings.supportWhatsappLink,
    supportTelegramLink: settings.supportTelegramLink,
    referralReward: String(settings.referralReward),
    withdrawalFeePercent: String(settings.withdrawalFeePercent),
    minimumWithdrawal: String(settings.minimumWithdrawal),
    processingTime: settings.processingTime,
    tapEarnEnabled: settings.tapEarnEnabled,
    tapEarnRewardAmount: String(settings.tapEarnRewardAmount),
    tapEarnIntervalHours: String(settings.tapEarnIntervalHours),
    tapEarnIntervalMinutes: String(settings.tapEarnIntervalMinutes),
    tapEarnDailyLimit: String(settings.tapEarnDailyLimit),
  };
}

export default function AdminSettings() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountForm, setAccountForm] = useState(initialAccountForm);
  const [settings, setSettings] = useState<GeneralSettingsDraft>(toDraft(DEFAULT_GENERAL_SETTINGS));
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      try {
        const [accountsResponse, settingsResponse] = await Promise.all([
          fetch("/api/admin/bank-accounts"),
          fetch("/api/admin/settings"),
        ]);
        const [accountsBody, settingsBody] = await Promise.all([
          accountsResponse.json(),
          settingsResponse.json(),
        ]);

        if (!accountsResponse.ok) throw new Error(accountsBody.error ?? "Could not load payment accounts");
        if (!settingsResponse.ok) throw new Error(settingsBody.error ?? "Could not load website settings");
        if (!active) return;

        setAccounts(accountsBody.accounts ?? []);
        setSettings(toDraft({ ...DEFAULT_GENERAL_SETTINGS, ...settingsBody.settings }));
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Could not load settings");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSettings();
    return () => {
      active = false;
    };
  }, []);

  async function addAccount() {
    try {
      const response = await fetch("/api/admin/bank-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(accountForm),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not add account");

      setAccounts((items) => [body.account, ...items]);
      setAccountForm(initialAccountForm);
      toast.success("Bank account added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add account");
    }
  }

  async function removeAccount(id: string) {
    try {
      const response = await fetch(`/api/admin/bank-accounts?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not delete account");

      setAccounts((items) => items.filter((item) => item.id !== id));
      toast.success("Bank account deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete account");
    }
  }

  async function toggleAccount(account: Account) {
    try {
      const response = await fetch("/api/admin/bank-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: account.id, active: !account.is_active }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not update account");

      setAccounts((items) => items.map((item) => item.id === account.id ? body.account : item));
      toast.success(`Account ${body.account.is_active ? "enabled" : "disabled"}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update account");
    }
  }

  async function saveSettings() {
    const payload: GeneralSettings = {
      platformName: settings.platformName,
      supportEmail: settings.supportEmail,
      supportWhatsappLink: settings.supportWhatsappLink,
      supportTelegramLink: settings.supportTelegramLink,
      referralReward: Number(settings.referralReward),
      withdrawalFeePercent: Number(settings.withdrawalFeePercent),
      minimumWithdrawal: Number(settings.minimumWithdrawal),
      processingTime: settings.processingTime,
      tapEarnEnabled: settings.tapEarnEnabled,
      tapEarnRewardAmount: Number(settings.tapEarnRewardAmount),
      tapEarnIntervalHours: Number(settings.tapEarnIntervalHours),
      tapEarnIntervalMinutes: Number(settings.tapEarnIntervalMinutes),
      tapEarnDailyLimit: Number(settings.tapEarnDailyLimit),
    };

    setSavingSettings(true);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save settings");

      setSettings(toDraft({ ...DEFAULT_GENERAL_SETTINGS, ...body.settings }));
      toast.success("Settings saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings");
    } finally {
      setSavingSettings(false);
    }
  }

  function updateSetting<Key extends keyof GeneralSettingsDraft>(key: Key, value: GeneralSettingsDraft[Key]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Configuration</p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Website Settings</h1>
      </div>

      {loadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{loadError}</p>}

      <div className="grid items-start gap-5 xl:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-black text-[#132238]">Official payment accounts</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="account-name">Account name</Label>
            <Input id="account-name" value={accountForm.accountName} onChange={(event) => setAccountForm({ ...accountForm, accountName: event.target.value })} className="mt-2" />
          </div>
          <div>
            <Label htmlFor="bank-name">Bank name</Label>
            <Input id="bank-name" value={accountForm.bankName} onChange={(event) => setAccountForm({ ...accountForm, bankName: event.target.value })} className="mt-2" />
          </div>
          <div>
            <Label htmlFor="account-number">Account number</Label>
            <Input id="account-number" value={accountForm.accountNumber} onChange={(event) => setAccountForm({ ...accountForm, accountNumber: event.target.value.replace(/\D/g, "").slice(0, 10) })} className="mt-2" inputMode="numeric" />
          </div>
          <div>
            <Label htmlFor="payment-purpose">Payment purpose</Label>
            <Input id="payment-purpose" value={accountForm.paymentPurpose} onChange={(event) => setAccountForm({ ...accountForm, paymentPurpose: event.target.value })} className="mt-2" />
          </div>
        </div>
        <Button onClick={addAccount} disabled={loading} className="mt-4 bg-[#ea1831] text-white">Add official account</Button>
        <div className="mt-5 space-y-2">
          {accounts.map((account) => (
            <div key={account.id} className="flex items-center gap-3 rounded-xl border p-3">
              <div className="min-w-0 flex-1">
                <p className="font-black text-[#132238]">{account.bank_name} · {account.account_number}</p>
                <p className="text-xs text-slate-400">{account.account_name} · {account.payment_purpose}</p>
              </div>
              <Switch checked={account.is_active} onCheckedChange={() => void toggleAccount(account)} aria-label={`Toggle ${account.bank_name} account`} />
              <Button size="icon" variant="ghost" onClick={() => void removeAccount(account.id)} aria-label="Delete account"><Trash2 size={16} /></Button>
            </div>
          ))}
          {!loading && !loadError && accounts.length === 0 && <p className="text-sm text-slate-400">No payment accounts configured.</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-black text-[#132238]">General settings</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="platform-name">Platform name</Label>
            <Input id="platform-name" value={settings.platformName} onChange={(event) => updateSetting("platformName", event.target.value)} />
          </div>
          <div>
            <Label htmlFor="support-email">Support email</Label>
            <Input id="support-email" type="email" value={settings.supportEmail} onChange={(event) => updateSetting("supportEmail", event.target.value)} />
          </div>
          <div>
            <Label htmlFor="referral-reward">Referral reward</Label>
            <Input id="referral-reward" type="number" min="0" value={settings.referralReward} onChange={(event) => updateSetting("referralReward", event.target.value)} />
          </div>
          <div>
            <Label htmlFor="withdrawal-fee">Withdrawal fee %</Label>
            <Input id="withdrawal-fee" type="number" min="0" max="100" step="0.01" value={settings.withdrawalFeePercent} onChange={(event) => updateSetting("withdrawalFeePercent", event.target.value)} />
          </div>
          <div>
            <Label htmlFor="minimum-withdrawal">Minimum withdrawal</Label>
            <Input id="minimum-withdrawal" type="number" min="0" value={settings.minimumWithdrawal} onChange={(event) => updateSetting("minimumWithdrawal", event.target.value)} />
          </div>
          <div>
            <Label htmlFor="processing-time">Processing time</Label>
            <Input id="processing-time" value={settings.processingTime} onChange={(event) => updateSetting("processingTime", event.target.value)} />
          </div>
        </div>
        <div className="mt-6 border-t border-slate-200 pt-5">
          <h3 className="font-black text-[#132238]">Support Contact Settings</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">These links appear on the customer Support page. Leave a field blank to hide that contact option.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="support-whatsapp">WhatsApp link</Label>
              <Input
                id="support-whatsapp"
                type="url"
                placeholder="https://wa.me/2348012345678"
                value={settings.supportWhatsappLink}
                onChange={(event) => updateSetting("supportWhatsappLink", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="support-telegram">Telegram link</Label>
              <Input
                id="support-telegram"
                type="url"
                placeholder="https://t.me/yourusername"
                value={settings.supportTelegramLink}
                onChange={(event) => updateSetting("supportTelegramLink", event.target.value)}
              />
            </div>
          </div>
        </div>
        <Button onClick={saveSettings} disabled={savingSettings || loading} className="mt-5 bg-[#132238] text-white">
          {savingSettings ? "Saving…" : "Save settings"}
        </Button>
      </section>
      </div>
    </div>
  );
}
