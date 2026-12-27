"use client";

import { useEffect, useState } from "react";
import { Clock3, Coins, Save, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type TapEarnSettings = {
  enabled: boolean;
  rewardAmount: number;
  intervalHours: number;
  intervalMinutes: number;
  dailyLimit: number;
};

const defaults: TapEarnSettings = {
  enabled: false,
  rewardAmount: 500,
  intervalHours: 1,
  intervalMinutes: 0,
  dailyLimit: 1,
};

const intervalPresets = [
  { label: "30 min", hours: 0, minutes: 30 },
  { label: "2 hours", hours: 2, minutes: 0 },
  { label: "6 hours", hours: 6, minutes: 0 },
  { label: "12 hours", hours: 12, minutes: 0 },
  { label: "24 hours", hours: 24, minutes: 0 },
];

export default function AdminTapEarnPage() {
  const [settings, setSettings] = useState<TapEarnSettings>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/tap-earn-settings", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load Tap & Earn settings");
        setSettings(body.settings);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Could not load Tap & Earn settings");
      })
      .finally(() => setLoading(false));
  }, []);

  function updateSetting<Key extends keyof TapEarnSettings>(key: Key, value: TapEarnSettings[Key]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function saveSettings() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/tap-earn-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save Tap & Earn settings");
      setSettings(body.settings);
      toast.success("Tap & Earn settings saved");
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save Tap & Earn settings";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const intervalMinutes = settings.intervalHours * 60 + settings.intervalMinutes;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Rewards configuration</p>
            <h1 className="mt-1 text-2xl font-black text-[#132238]">Tap &amp; Earn Settings</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Set the reward, the time users must wait before their next claim, and the daily claim cap.
            </p>
          </div>
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-black ${settings.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
            <span className={`h-2 w-2 rounded-full ${settings.enabled ? "bg-emerald-500" : "bg-slate-400"}`} />
            {settings.enabled ? "Enabled" : "Disabled"}
          </span>
        </div>

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}

        <div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Timer size={19} /></span>
            <div>
              <p className="font-black text-[#132238]">Enable Tap &amp; Earn</p>
              <p className="mt-0.5 text-xs text-slate-500">Users can claim rewards when their timer is ready.</p>
            </div>
          </div>
          <Switch
            checked={settings.enabled}
            onCheckedChange={(enabled) => updateSetting("enabled", enabled)}
            aria-label="Enable Tap and Earn"
            disabled={loading || saving}
          />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="tap-earn-reward-amount">Amount per claim (₦)</Label>
            <Input
              id="tap-earn-reward-amount"
              className="mt-2"
              type="number"
              min="0.01"
              max="999999999999.99"
              step="0.01"
              value={settings.rewardAmount}
              onChange={(event) => updateSetting("rewardAmount", Number(event.target.value))}
              disabled={loading || saving}
            />
          </div>
          <div>
            <Label htmlFor="tap-earn-daily-limit">Maximum claims per day</Label>
            <Input
              id="tap-earn-daily-limit"
              className="mt-2"
              type="number"
              min="1"
              max="1000"
              step="1"
              value={settings.dailyLimit}
              onChange={(event) => updateSetting("dailyLimit", Number(event.target.value))}
              disabled={loading || saving}
            />
          </div>
          <div>
            <Label htmlFor="tap-earn-interval-hours">Next claim interval (hours)</Label>
            <Input
              id="tap-earn-interval-hours"
              className="mt-2"
              type="number"
              min="0"
              max="720"
              step="1"
              value={settings.intervalHours}
              onChange={(event) => updateSetting("intervalHours", Number(event.target.value))}
              disabled={loading || saving}
            />
          </div>
          <div>
            <Label htmlFor="tap-earn-interval-minutes">Additional minutes</Label>
            <Input
              id="tap-earn-interval-minutes"
              className="mt-2"
              type="number"
              min="0"
              max="59"
              step="1"
              value={settings.intervalMinutes}
              onChange={(event) => updateSetting("intervalMinutes", Number(event.target.value))}
              disabled={loading || saving}
            />
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2">
            <Clock3 size={17} className="text-[#ea1831]" />
            <p className="text-sm font-black text-[#132238]">Quick interval presets</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {intervalPresets.map((preset) => {
              const selected = settings.intervalHours === preset.hours && settings.intervalMinutes === preset.minutes;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setSettings((current) => ({ ...current, intervalHours: preset.hours, intervalMinutes: preset.minutes }))}
                  disabled={loading || saving}
                  className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${selected ? "border-[#ea1831] bg-red-50 text-[#c9152b]" : "border-slate-200 text-slate-600 hover:border-slate-400"} disabled:opacity-50`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <Coins size={15} /> Current wait: {Math.floor(intervalMinutes / 60)}h {intervalMinutes % 60}m
          </p>
          <Button onClick={() => void saveSettings()} disabled={loading || saving} className="bg-[#132238] text-white">
            <Save size={16} className="mr-2" />{saving ? "Saving…" : "Save Tap & Earn settings"}
          </Button>
        </div>
      </section>
    </div>
  );
}
