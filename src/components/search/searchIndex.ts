import { can, type Permission, type Role } from "@/config/roles";
import { tabsFor } from "@/components/settings/SettingsScreen";
import { BUTTON_SECTIONS } from "@/components/search/searchButtons";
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
  /** Its items are buttons (searchButtons.ts): the results say "Button". */
  isButtons?: boolean;
  items: Item[];
}

export interface IndexResult {
  key: string;
  title: string;
  where: string;
  href: string;
  isButton: boolean;
}

const SECTIONS: Section[] = [...SETTINGS_SECTIONS, ...PAGE_SECTIONS, ...BUTTON_SECTIONS];

/** The address with the extra parts added after ? or &. */
const withQuery = (href: string, parts: (string | undefined)[]) => parts.filter(Boolean).reduce<string>((url, part) => `${url}${url.includes("?") ? "&" : "?"}${part}`, href);

/** A word without a plural "s", so "limits" finds "limit" (and "limit" finds "limits"). */
const stem = (word: string) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);
const wordsIn = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stem);

/**
 * Team (23 Dec): word by word, in any order: every typed word starts a word of the name, so "limit", "time limits"
 * and "approval limit" all find "Approval time limit". Two words written as one also match ("optout" finds "Opt out").
 */
export function matchesWords(typed: string, text: string) {
  const wanted = wordsIn(typed);
  const words = wordsIn(text);
  const joined = words.slice(0, -1).map((word, index) => word + words[index + 1]);
  return wanted.length > 0 && wanted.every((part) => words.some((word) => word.startsWith(part)) || joined.some((pair) => pair.startsWith(part)));
}

/** The fields and sections that match what was typed, among those the person's role can open. */
export function searchIndex(role: Role, needle: string): IndexResult[] {
  if (needle.trim().length < 2) return [];
  const tabs = new Set(tabsFor(role).map((tab) => tab.id));
  const canSettings = can(role, "OPEN_SETTINGS");
  return SECTIONS.filter((section) => (!section.settingsTab || (canSettings && tabs.has(section.settingsTab as never))) && (!section.permission || can(role, section.permission)))
    .flatMap((section) =>
      section.items
        .filter(([title, , words]) => matchesWords(needle, `${title} ${words ?? ""}`))
        .map(([title, find, , address]) => ({
          key: `${section.isButtons ? "button" : "find"}-${section.where}-${title}`,
          title,
          where: section.where,
          isButton: Boolean(section.isButtons),
          href: withQuery(section.href, [address, find && `find=${find}`]),
        })),
    );
}
