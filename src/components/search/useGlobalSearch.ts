"use client";

import { useEffect, useState } from "react";
import { can, type Role } from "@/config/roles";
import { stageLabel } from "@/config/stages";
import { useFeatureFlags, useSettings } from "@/lib/api/admin";
import { useProducts } from "@/lib/api/catalogue";
import { useBuyers, useDeals } from "@/lib/api/crm";
import { useCompanies, useContacts, useOrders } from "@/lib/api/records";
import { humanize } from "@/lib/format";
import { useSession } from "@/store/session";
import { NAV_ITEMS } from "@/components/Sidebar";
import { settingNameOf } from "@/components/settings/BusinessSettings";
import { tabsFor } from "@/components/settings/SettingsScreen";
import { matchesWords, searchIndex } from "@/components/search/searchIndex";

export interface SearchResult {
  key: string;
  title: string;
  subtitle: string;
  /** Shown on the right, beside the arrow: what the result is (a deal's stage, "Contact", "Product"…). */
  trailing: string;
  href: string;
}

const RESULTS_PER_KIND = 5;
const FIELD_RESULTS = 12;
const TYPING_PAUSE_MS = 250;
/** Contacts and companies are searched by the backend (?q=), so only after two letters. */
const MIN_SERVER_QUERY = 2;

const matches = (needle: string, ...texts: (string | null | undefined)[]) => texts.join(" ").toLowerCase().includes(needle);
const ALL_BUYERS = {};
const BUSINESS = "Settings → Business";

/** The names of the boxes inside a setting (e.g. each role's limit), as the Business tab labels them. */
const innerNames = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? Object.keys(value).map(humanize) : []);

/** Team review (22 Dec): the pages, Settings sections and Catalog tabs the role can open, so "channel" finds Channels. */
function placesFor(role: Role): SearchResult[] {
  const pages = NAV_ITEMS.filter((item) => !item.permission || can(role, item.permission)).map((item) => ({ key: `page-${item.href}`, title: item.label, subtitle: "Page", trailing: "Page", href: item.href }));
  const settings = can(role, "OPEN_SETTINGS") ? tabsFor(role).map((tab) => ({ key: `settings-${tab.id}`, title: tab.label, subtitle: "Settings", trailing: "Settings", href: `/settings?tab=${tab.id}` })) : [];
  const catalogTabs = [
    { view: "ERP_ITEMS", label: "ERP items", show: can(role, "SEE_ERP_ITEMS") },
    { view: "ERP_COSTS", label: "ERP costs", show: can(role, "SEE_ERP_COSTS") },
    { view: "REPRICE", label: "Reprice", show: can(role, "REPRICE_QUOTES") },
  ]
    .filter((tab) => tab.show)
    .map((tab) => ({ key: `catalog-${tab.view}`, title: tab.label, subtitle: "Catalog", trailing: "Catalog", href: `/products?view=${tab.view}` }));
  return [...pages, ...settings, ...catalogTabs];
}

/**
 * Team review (18 Dec): one search over deals, contacts, companies, products and orders; each result opens its page.
 * Deals, products and orders are filtered from their loaded lists; contacts and companies come from the backend.
 * 22 Dec: also the pages and sections (placesFor) and the buyers by name, phone or email.
 */
export function useGlobalSearch(query: string): SearchResult[] {
  const needle = query.trim().toLowerCase();
  const [serverQuery, setServerQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setServerQuery(needle.length >= MIN_SERVER_QUERY ? needle : ""), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [needle]);

  const { role } = useSession();
  const { data: deals } = useDeals();
  const { data: buyers } = useBuyers(needle ? ALL_BUYERS : null);
  const { data: contacts } = useContacts(serverQuery || null);
  const { data: companies } = useCompanies(serverQuery || null);
  const { data: products } = useProducts();
  const { data: orders } = useOrders("");
  // Team (23 Dec): the Business tab's settings as the backend sends them, so a new one ("Approval cap limits") and
  // the boxes inside it are found too, not only the ones named in the search list. Asked for only once something is typed.
  const canSeeBusiness = can(role, "OPEN_SETTINGS") && tabsFor(role).some((tab) => tab.id === "business");
  const { data: settings } = useSettings(canSeeBusiness && Boolean(needle));
  const { data: flags } = useFeatureFlags(canSeeBusiness && Boolean(needle));

  const dealResults = (deals ?? [])
    .filter((deal) => matches(needle, deal.number, deal.buyer_name))
    .slice(0, needle ? RESULTS_PER_KIND : 8)
    .map((deal) => ({ key: deal.id, title: deal.number, subtitle: deal.buyer_name ?? "", trailing: deal.stage === "READY_TO_CLOSE" ? "Ready" : stageLabel(deal.stage), href: `/deals/${deal.id}` }));
  // With nothing typed, the latest deals only (the pages are already in the side menu).
  if (!needle) return dealResults;

  const placeResults = placesFor(role).filter((place) => matchesWords(needle, `${place.title} ${place.subtitle}`));
  // Team review (23 Dec): every field, column and setting too ("country" lists each place a country is set).
  const liveSettings = [
    ...(settings ?? []).filter((setting) => !setting.key.startsWith("features.")).map((setting) => ({ key: setting.key, inner: innerNames(setting.value) })),
    ...(flags ?? []).map((flag) => ({ key: `features.${flag.key}`, inner: [] })),
  ];
  const settingResults = liveSettings
    .filter((setting) => matchesWords(needle, `${settingNameOf(setting.key)} ${setting.key} ${setting.inner.join(" ")}`))
    .map((setting) => {
      // Found by a box inside it: that box is named under the setting.
      const box = matchesWords(needle, `${settingNameOf(setting.key)} ${setting.key}`) ? undefined : setting.inner.find((name) => matchesWords(needle, name));
      return { key: `setting-${setting.key}`, title: settingNameOf(setting.key), subtitle: box ? `${BUSINESS} → ${box}` : BUSINESS, trailing: "Settings", href: `/settings?tab=business&find=${encodeURIComponent(setting.key)}` };
    });
  const indexResults = searchIndex(role, needle);
  // Team (24 Dec): a button and a field with the same name in the same place show once, as the button.
  const fieldResults = indexResults
    .filter((field) => field.isButton || !indexResults.some((other) => other.isButton && other.title === field.title && other.where === field.where))
    .filter((field) => !placeResults.some((place) => place.title === field.title && place.href === field.href.split("&")[0]))
    .filter((field) => !(field.where === BUSINESS && settingResults.some((setting) => setting.title === field.title)))
    .slice(0, FIELD_RESULTS)
    .map((field) => ({ key: field.key, title: field.title, subtitle: field.where, trailing: field.isButton ? "Button" : field.where.split(" → ")[0], href: field.href }));
  const buyerResults = (buyers ?? [])
    .filter((buyer) => matches(needle, buyer.name, buyer.company?.name, buyer.phone, buyer.email))
    .slice(0, RESULTS_PER_KIND)
    .map((buyer) => ({ key: `contact-${buyer.contact_id}`, title: buyer.name || buyer.email || buyer.phone || "Unnamed buyer", subtitle: [buyer.company?.name, buyer.email ?? buyer.phone].filter(Boolean).join(" · "), trailing: "Buyer", href: `/contacts?contact=${buyer.contact_id}` }));
  const contactResults = serverQuery
    ? (contacts ?? []).filter((contact) => !buyerResults.some((buyer) => buyer.key === `contact-${contact.id}`)).slice(0, RESULTS_PER_KIND).map((contact) => ({ key: `contact-${contact.id}`, title: contact.full_name || contact.email || "Unnamed contact", subtitle: [contact.designation, contact.email].filter(Boolean).join(" · "), trailing: "Contact", href: `/contacts?contact=${contact.id}` }))
    : [];
  const companyResults = serverQuery
    ? (companies ?? []).slice(0, RESULTS_PER_KIND).map((company) => ({ key: `company-${company.id}`, title: company.name, subtitle: [company.city, company.country_code].filter(Boolean).join(", "), trailing: "Company", href: `/contacts?company=${company.id}` }))
    : [];
  const productResults = (products ?? [])
    .filter((product) => matches(needle, product.name, product.sku, product.category_code))
    .slice(0, RESULTS_PER_KIND)
    .map((product) => ({ key: `product-${product.id}`, title: product.name, subtitle: product.sku, trailing: "Product", href: `/products?product=${product.id}` }));
  const dealOf = (dealId: string) => deals?.find((deal) => deal.id === dealId);
  const orderResults = (orders ?? [])
    .filter((order) => matches(needle, order.number, dealOf(order.deal_id)?.number, dealOf(order.deal_id)?.buyer_name))
    .slice(0, RESULTS_PER_KIND)
    .map((order) => ({ key: `order-${order.id}`, title: order.number, subtitle: [dealOf(order.deal_id)?.buyer_name, humanize(order.status)].filter(Boolean).join(" · "), trailing: "Order", href: `/deals/${order.deal_id}` }));

  return [...placeResults, ...settingResults, ...fieldResults, ...dealResults, ...buyerResults, ...contactResults, ...companyResults, ...productResults, ...orderResults];
}
