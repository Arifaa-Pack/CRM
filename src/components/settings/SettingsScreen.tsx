"use client";

import { Briefcase, Building2, Coins, type LucideIcon, MessageSquare, MessageSquareText, Power, Trash2, Users } from "lucide-react";
import { type Permission, type Role, can } from "@/config/roles";
import { useSession } from "@/store/session";
import { BusinessSettings } from "@/components/settings/BusinessSettings";
import { ChannelsSettings } from "@/components/settings/ChannelsSettings";
import { CompanySettings } from "@/components/settings/CompanySettings";
import { DeletedItems } from "@/components/settings/DeletedItems";
import { KillSwitchPanel } from "@/components/settings/KillSwitchPanel";
import { MessageTexts } from "@/components/settings/MessageTexts";
import { PricesSettings } from "@/components/settings/PricesSettings";
import { UsersSettings } from "@/components/settings/UsersSettings";
import { ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";
import { PhoneTabBar } from "@/components/PhoneTabBar";

const TABS = [
  { id: "business", label: "Business" },
  { id: "users", label: "Users" },
  { id: "prices", label: "Prices" },
  { id: "channels", label: "Channels" },
  { id: "texts", label: "Message texts" },
  { id: "company", label: "Company" },
  { id: "kill-switch", label: "Kill switch" },
  { id: "deleted", label: "Deleted items" },
] as const;

type Tab = (typeof TABS)[number]["id"];

const TAB_ICON: Record<Tab, LucideIcon> = {
  business: Briefcase,
  users: Users,
  prices: Coins,
  channels: MessageSquare,
  texts: MessageSquareText,
  company: Building2,
  "kill-switch": Power,
  deleted: Trash2,
};

/**
 * Tabs that need more than opening Settings. Everything on Prices (the currency rates; the v2 material rates are gone) is
 * manager / MD only in CRM_API.md, so Admin doesn't get the tab (it would only call endpoints that answer 403).
 */
// Deleted items (4 Dec, §1.4): the manager and the MD only.
const TAB_PERMISSION: Partial<Record<Tab, Permission>> = { prices: "DECIDE_MATERIAL_PRICES", deleted: "SEE_DELETED" };
export const tabsFor = (role: Role) => TABS.filter((item) => !TAB_PERMISSION[item.id] || can(role, TAB_PERMISSION[item.id]!));

/** §20.11 settings for manager, admin and MD (§5.2 message texts and §5.3 company details, 18 Nov). Who may change what is decided per tab (and again by the backend). */
export function SettingsScreen() {
  const { user, role } = useSession();
  const [tab, setTab] = useUrlTab<Tab>("tab", "business", TABS.map((item) => item.id));

  // Wait for the signed-in person, then stop roles without Settings (e.g. Sales opening /settings by its address)
  // before any settings data is asked for.
  if (!user) return <LoadingState />;
  if (!can(role, "OPEN_SETTINGS")) {
    // Team review (21 Dec): the same panel as every page a role may not open.
    return <ErrorState message="requires role manager" />;
  }

  return (
    <>
      <PageHeader title="Settings">
        <div className="hidden max-w-full overflow-x-auto lg:block">
          <SegmentedControl options={tabsFor(role)} value={tab} onChange={setTab} label="Section" />
        </div>
      </PageHeader>
      <PhoneTabBar tabs={tabsFor(role).map((item) => ({ ...item, icon: TAB_ICON[item.id] }))} value={tab} onChange={setTab} label="Section" />
      {tab === "business" && <BusinessSettings canEdit={can(role, "OPEN_SETTINGS")} />}
      {/* data-find: where the global search scrolls to (team review, 23 Dec). */}
      {tab === "users" && (
        <div data-find="users">
          <UsersSettings canManage={can(role, "MANAGE_USERS")} />
        </div>
      )}
      {tab === "prices" && can(role, "DECIDE_MATERIAL_PRICES") && (
        <div data-find="prices">
          <PricesSettings canSeeFx={can(role, "SEE_FX")} />
        </div>
      )}
      {tab === "channels" && <ChannelsSettings canEditNumbers={can(role, "EDIT_CHANNELS")} canEditTemplates={can(role, "EDIT_TEMPLATES")} />}
      {tab === "texts" && (
        <div data-find="texts">
          <MessageTexts canEdit={can(role, "EDIT_TEXTS")} />
        </div>
      )}
      {tab === "company" && <CompanySettings canEdit={can(role, "EDIT_COMPANY")} />}
      {tab === "kill-switch" && <KillSwitchPanel canSet={can(role, "SET_KILL_SWITCH")} />}
      {tab === "deleted" && can(role, "SEE_DELETED") && (
        <div data-find="deleted">
          <DeletedItems />
        </div>
      )}
    </>
  );
}
