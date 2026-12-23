import { can, type Permission, type Role } from "@/config/roles";
import { tabsFor } from "@/components/settings/SettingsScreen";
import { PAGE_SECTIONS } from "@/components/search/searchPages";
import { SETTINGS_SECTIONS } from "@/components/search/searchSettings";

/**
 * Team review (23 Dec): "search anything". Every field, column, section and setting of the CRM, with the page it is
 * on, so "country" lists each place a country is set. A new field on a screen gets a line here too.
 * One item: [what it is called, the data-find mark it scrolls to, other words people type, more of the address
 * (e.g. "tool=priceList" opens that Catalog tool)]; all but the name are optional.
 */
export type Item = [title: string, find?: string, words?: string, address?: string];
export interface Section {
  where: string;
  href: string;
  /** The Settings tab it is on: shown only when the person's role has that tab. */
  settingsTab?: string;
  permission?: Permission;
  items: Item[];
}

export interface IndexResult {
  key: string;
  title: string;
  where: string;
  href: string;
}

const SECTIONS: Section[] = [...SETTINGS_SECTIONS, ...PAGE_SECTIONS];

/** The address with the extra parts added after ? or &. */
const withQuery = (href: string, parts: (string | undefined)[]) => parts.filter(Boolean).reduce<string>((url, part) => `${url}${url.includes("?") ? "&" : "?"}${part}`, href);

/** Letters and digits only, so "opt out", "opt-out" and "optout" all match. */
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** The fields and sections that match what was typed, among those the person's role can open. */
export function searchIndex(role: Role, needle: string): IndexResult[] {
  const typed = plain(needle);
  if (typed.length < 2) return [];
  const tabs = new Set(tabsFor(role).map((tab) => tab.id));
  const canSettings = can(role, "OPEN_SETTINGS");
  return SECTIONS.filter((section) => (!section.settingsTab || (canSettings && tabs.has(section.settingsTab as never))) && (!section.permission || can(role, section.permission)))
    .flatMap((section) =>
      section.items
        .filter(([title, , words]) => plain(`${title} ${words ?? ""}`).includes(typed))
        .map(([title, find, , address]) => ({
          key: `find-${section.where}-${title}`,
          title,
          where: section.where,
          href: withQuery(section.href, [address, find && `find=${find}`]),
        })),
    );
}
