"use client";

/** §21 dashboards, §20.11 settings (business settings, users, channels, prices, kill switch) and my account. */
import { useSyncExternalStore } from "react";
import { api, markAuthenticatorOn, unwrap, type Schemas } from "./client";
import { runAction } from "./crm";
import { useApi } from "./use-api";
import { isDemoMode, subscribeDemoMode } from "@/lib/demo/demo-api";
import { sampleMdInsights } from "@/lib/demo/demo-md-insights";

export type SalespersonBoard = Schemas["SalespersonBoard"];
export type ManagerBoard = Schemas["ManagerBoard"];
export type MdBoard = Schemas["MdBoard"];
export type Setting = Schemas["SettingOut"];
export type FxRate = Schemas["FxRow"];
export type StaffAccount = Schemas["UserAdminOut"];
export type NewStaff = Schemas["UserCreateIn"];
export type StaffPatch = Schemas["UserPatchIn"];
export type ChannelAccount = Schemas["ChannelAccountOut"];
export type ChannelPatch = Schemas["ChannelAccountPatch"];
/** Every edit is a version (18 Nov): `version`, `provider_name`, `live`. */
export type Template = Schemas["TemplateOut"];
export type TemplateInput = Schemas["TemplateIn"];
export type TemplateStatus = Schemas["TemplateStatusIn"]["provider_status"];
export type KillSwitchLevel = Schemas["KillSwitchIn"]["level"];
export type Period = { from: string; to: string };

const periodQuery = (period: Period) => ({ period_from: period.from || undefined, period_to: period.to || undefined });
const periodKey = (period: Period) => `${period.from}:${period.to}`;
const userPath = (id: string) => ({ params: { path: { user_id: id } } });

// ---------- Dashboards (§21) ----------

/** userId (manager / MD): another salesperson's numbers; empty is the signed-in user's own. */
/** `period` null: not asked yet (the page waits for the browser's date). */
export const useSalespersonBoard = (period: Period | null, userId = "") =>
  useApi(period ? `dashboards:sales:${periodKey(period)}:${userId}` : null, async () => unwrap(await api.GET("/v1/dashboards/salesperson", { params: { query: { ...periodQuery(period!), user_id: userId || undefined } } })));
export const useManagerBoard = (period: Period, canSee: boolean) =>
  useApi(canSee ? `dashboards:manager:${periodKey(period)}` : null, async () => unwrap(await api.GET("/v1/dashboards/manager", { params: { query: periodQuery(period) } })));
export const useMdBoard = (period: Period, canSee: boolean) =>
  useApi(canSee ? `dashboards:md:${periodKey(period)}` : null, async () => unwrap(await api.GET("/v1/dashboards/md", { params: { query: periodQuery(period) } })));
/** §7A.3: how many deals are escalated to the manager. The API has no count yet, so the deals board is paged and counted. */
export const useEscalatedCount = (canSee: boolean) =>
  useApi(canSee ? "dashboards:escalated" : null, async () => {
    let count = 0;
    let cursor: string | undefined;
    do {
      const page = unwrap(await api.GET("/v1/deals", { params: { query: { escalated: true, limit: 100, cursor } } }));
      count += page.items.length;
      cursor = page.next_cursor ?? undefined;
    } while (cursor);
    return count;
  });

/**
 * MD view (usability review, 18 Dec): website visitors, won-deal prices, best sellers and busy times. The API has no
 * endpoint for these yet (asked for in the backend document), so they show with sample data only. Keys: hour "0"–"23",
 * month "2026-11", date "2026-12-02".
 */
export interface MdInsights {
  website: { visitors: number; became_buyers: number };
  won_deals: { number: string; buyer: string; product: string; quantity: number; unit: string; unit_price_aed: number; total_aed: number; won_at: string }[];
  best_sellers: { product: string; quantity: number; deals: number }[];
  sales_by_hour: Record<string, number>;
  sales_by_month: Record<string, number>;
  sales_by_date: Record<string, number>;
}

export function useMdInsights(canSee: boolean) {
  const isSampleData = useSyncExternalStore(subscribeDemoMode, isDemoMode, () => false);
  return useApi(canSee && isSampleData ? "dashboards:md-insights" : null, async () => sampleMdInsights());
}
export const useDashboardSummary = (canSee: boolean) => useApi(canSee ? "dashboards:summary" : null, async () => unwrap(await api.GET("/v1/dashboard/summary")));

// ---------- Business settings, feature switches, FX (§20.11, D38) ----------

export const useSettings = () => useApi("settings", async () => unwrap(await api.GET("/v1/settings")));
/** §20.11 the feature switches and whether each is on (2 Dec: the screen can now show the state, not only switch). */
export const useFeatureFlags = () => useApi("feature-flags", async () => unwrap(await api.GET("/v1/feature-flags")));
export const useFxRates = (canSee: boolean) => useApi(canSee ? "fx" : null, async () => unwrap(await api.GET("/v1/fx-rates")));

export function saveSetting(key: string, value: unknown) {
  return runAction(async () => unwrap(await api.PUT("/v1/settings/{key}", { params: { path: { key } }, body: { value } })), "Setting saved", ["settings"]);
}

export function setFeatureFlag(key: string, enabled: boolean) {
  return runAction(async () => unwrap(await api.PUT("/v1/feature-flags/{key}", { params: { path: { key } }, body: { enabled } })), enabled ? "Switched on" : "Switched off", ["settings", "feature-flags"]);
}

/** The manager can override a day's rate (it replaces that day's rate). */
export function overrideFxRate(currency: string, rateToAed: string, asOf: string) {
  return runAction(async () => unwrap(await api.POST("/v1/fx-rates", { body: { currency, rate_to_aed: rateToAed, as_of: asOf } })), `${currency} rate saved`, ["fx"]);
}

// ---------- Users (§20.11, §9.3) ----------

/** BE-12 (19 Dec): who may cover me while I'm away: the active salespeople and managers, never me (any staff). */
export const useBackups = () => useApi("staff:backups", async () => unwrap(await api.GET("/v1/users/backups")));

export const useStaffAccounts = (canSee: boolean) => useApi(canSee ? "staff" : null, async () => unwrap(await api.GET("/v1/users")));
/** 2.10 (#270): the account's lock and every PC locked by wrong passwords, locked ones first ("staff:" so Unlock reloads it). */
export const useStaffLockouts = (userId: string | null) => useApi(userId ? `staff:${userId}:lockouts` : null, async () => unwrap(await api.GET("/v1/users/{user_id}/lockouts", userPath(userId!))));

/** The one-time password in the answer is shown once. */
export function createStaff(staff: NewStaff) {
  return runAction(async () => unwrap(await api.POST("/v1/users", { body: staff })), `${staff.full_name} added`, ["staff"]);
}

export function editStaff(id: string, patch: StaffPatch) {
  return runAction(async () => unwrap(await api.PATCH("/v1/users/{user_id}", { ...userPath(id), body: patch })), "User saved", ["staff"]);
}

export function resetStaffMfa(account: StaffAccount) {
  return runAction(async () => unwrap(await api.POST("/v1/users/{user_id}/reset-mfa", userPath(account.id))), `${account.full_name} will set up the authenticator again`, ["staff"]);
}

/**
 * #280 / #334 (16-17 Dec): a new one-time password for 24 hours, shown once; by the admin, the manager or the MD at
 * any time, never for one's own account. The person's sessions end; they choose their password at the next sign-in.
 */
export function issueOneTimePassword(account: StaffAccount) {
  return runAction(
    async () => unwrap(await api.POST("/v1/users/{user_id}/one-time-password", userPath(account.id))),
    `New one-time password for ${account.full_name}`,
    ["staff"],
  );
}

export function unlockStaff(account: StaffAccount) {
  return runAction(async () => unwrap(await api.POST("/v1/users/{user_id}/unlock", userPath(account.id))), `${account.full_name} unlocked`, ["staff"]);
}

/** §9.3 away / holiday with a backup who covers (the person themself, the manager or an admin). */
export function setAvailability(userId: string, isAway: boolean, backupUserId: string | null) {
  return runAction(async () => unwrap(await api.PUT("/v1/users/{user_id}/availability", { ...userPath(userId), body: { is_away: isAway, backup_user_id: backupUserId } })), isAway ? "Marked away" : "Marked back", ["staff", "me"]);
}

// ---------- Channels (§20.11) ----------

export const useChannelAccounts = () => useApi("channels", async () => unwrap(await api.GET("/v1/admin/channel-accounts")));
/** Every version, newest first (one call serves both the main table and each template's history). */
export const useTemplates = () => useApi("templates", async () => unwrap(await api.GET("/v1/admin/message-templates")));

/** The newest version of each template (channel + name + language), with the version being sent next to it. */
export function currentTemplates(versions: Template[]) {
  const groups = new Map<string, Template[]>();
  for (const version of versions) {
    const key = `${version.channel}:${version.name}:${version.language}`;
    groups.set(key, [...(groups.get(key) ?? []), version]);
  }
  return [...groups.values()].map((group) => {
    const sorted = [...group].sort((a, b) => b.version - a.version);
    return { newest: sorted[0], live: sorted.find((version) => version.live) ?? null, versions: sorted };
  });
}

export type NewChannelAccount = Schemas["ChannelAccountIn"];

/** WP-E7 (admin, MFA): a WhatsApp number, the sales e-mail address or the Telegram bot on a fresh install. */
export function addChannelAccount(account: NewChannelAccount) {
  return runAction(async () => unwrap(await api.POST("/v1/admin/channel-accounts", { body: account })), `${account.display_name} added`, ["channels"]);
}

export function editChannelAccount(id: string, patch: ChannelPatch) {
  return runAction(async () => unwrap(await api.PATCH("/v1/admin/channel-accounts/{account_id}", { params: { path: { account_id: id } }, body: patch })), "Number saved", ["channels"]);
}

/** A WhatsApp template waits for Meta's approval (`submitted`); only approved ones can be sent. */
export function saveTemplate(template: TemplateInput) {
  return runAction(async () => unwrap(await api.PUT("/v1/admin/message-templates", { body: template })), "Template saved", ["templates"]);
}

export function setTemplateStatus(template: Template, status: TemplateStatus) {
  return runAction(async () => unwrap(await api.POST("/v1/admin/message-templates/{template_id}/status", { params: { path: { template_id: template.id } }, body: { provider_status: status } })), "Template status saved", ["templates"]);
}

// ---------- The kill switch (D35; the v2 material-rate calls are gone, step 12) ----------

export const useKillSwitch = () => useApi("kill-switch", async () => unwrap(await api.GET("/v1/admin/kill-switch")));

export type KillChannel = "whatsapp" | "email" | "telegram" | "phone" | "web_chat" | "voice";

/** #278 (16 Dec): one channel off (nothing goes out or answers on it) or on again, whatever the level. Logged. */
export function setKillSwitchChannel(channel: KillChannel, off: boolean) {
  return runAction(
    async () => unwrap(await api.PUT("/v1/admin/kill-switch/channels/{channel}", { params: { path: { channel } }, body: { off } })),
    off ? "Channel switched off" : "Channel switched on",
    ["kill-switch"],
  );
}

export function setKillSwitch(level: KillSwitchLevel) {
  return runAction(async () => unwrap(await api.PUT("/v1/admin/kill-switch", { body: { level } })), level === "off" ? "Everything is running" : "Kill switch set", ["kill-switch"]);
}

// ---------- My account (§3, D26) ----------

export async function startAuthenticatorSetup() {
  return runAction(async () => unwrap(await api.POST("/v1/auth/totp/enrol")), "Add this key to your authenticator app", []);
}

export function confirmAuthenticator(code: string) {
  return runAction(
    async () => {
      const result = unwrap(await api.POST("/v1/auth/totp/confirm", { body: { code } }));
      markAuthenticatorOn();
      return result;
    },
    "Authenticator on: log in again to use it",
    ["me"],
  );
}

/**
 * #149 (16 Dec): the person's own link to the company bot (valid 24 hours); opening it and pressing Start in Telegram
 * links their alerts. 503 `telegram_unset` while the bot is not set up (the toast says so).
 */
export function telegramAlertLink() {
  return runAction(async () => unwrap(await api.GET("/v1/auth/me/telegram-link")), "Open Telegram and press Start", []);
}

export function changeMyPassword(currentPassword: string, newPassword: string) {
  return runAction(async () => unwrap(await api.POST("/v1/auth/password", { body: { current_password: currentPassword, new_password: newPassword } })), "Password changed", []);
}
