"use client";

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
import { LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { Dropdown } from "@/components/Dropdown";
import { useUrlTab } from "@/hooks/useRemembered";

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

/**
 * Tabs that need more than opening Settings. Everything on Prices (the currency rates; the v2 material rates are gone) is
 * manager / MD only in CRM_API.md, so Admin doesn't get the tab (it would only call endpoints that answer 403).
 */
// Deleted items (4 Dec, §1.4): the manager and the MD only.
const TAB_PERMISSION: Partial<Record<Tab, Permission>> = { prices: "DECIDE_MATERIAL_PRICES", deleted: "SEE_DELETED" };
const tabsFor = (role: Role) => TABS.filter((item) => !TAB_PERMISSION[item.id] || can(role, TAB_PERMISSION[item.id]!));

/** §20.11 settings for manager, admin and MD (§5.2 message texts and §5.3 company details, 18 Nov). Who may change what is decided per tab (and again by the backend). */
export function SettingsScreen() {
  const { user, role } = useSession();
  const [tab, setTab] = useUrlTab<Tab>("tab", "business", TABS.map((item) => item.id));

  // Wait for the signed-in person, then stop roles without Settings (e.g. Sales opening /settings by its address)
  // before any settings data is asked for.
  if (!user) return <LoadingState />;
  if (!can(role, "OPEN_SETTINGS")) {
    return (
      <div className="animate-enter panel py-16 text-center">
        <p className="font-medium">Not available</p>
        <p className="mt-1 text-sm text-neutral-500">Settings are not available for your role.</p>
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Settings">
        {/* Seven tabs don't fit a phone or tablet: there they are one dropdown, so every section is reachable without swiping. */}
        <div className="lg:hidden">
          <Dropdown
            label="Section"
            value={tab}
            options={tabsFor(role).map((item) => ({ value: item.id, label: item.label }))}
            onChange={(next) => setTab(next as Tab)}
            className="glass h-10 w-full rounded-full px-4 text-sm font-medium shadow-sm outline-none"
          />
        </div>
        <div className="hidden max-w-full overflow-x-auto lg:block">
          <SegmentedControl options={tabsFor(role)} value={tab} onChange={setTab} label="Section" />
        </div>
      </PageHeader>
      {tab === "business" && <BusinessSettings canEdit={can(role, "OPEN_SETTINGS")} />}
      {tab === "users" && <UsersSettings canManage={can(role, "MANAGE_USERS")} />}
      {tab === "prices" && can(role, "DECIDE_MATERIAL_PRICES") && <PricesSettings canSeeFx={can(role, "SEE_FX")} />}
      {tab === "channels" && <ChannelsSettings canEditNumbers={can(role, "EDIT_CHANNELS")} canEditTemplates={can(role, "EDIT_TEMPLATES")} />}
      {tab === "texts" && <MessageTexts canEdit={can(role, "EDIT_TEXTS")} />}
      {tab === "company" && <CompanySettings canEdit={can(role, "EDIT_COMPANY")} />}
      {tab === "kill-switch" && <KillSwitchPanel canSet={can(role, "SET_KILL_SWITCH")} />}
      {tab === "deleted" && can(role, "SEE_DELETED") && <DeletedItems />}
    </>
  );
}
