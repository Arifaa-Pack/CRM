"use client";

import { useEffect, useState } from "react";
import { stageLabel } from "@/config/stages";
import { useProducts } from "@/lib/api/catalogue";
import { useDeals } from "@/lib/api/crm";
import { useCompanies, useContacts, useOrders } from "@/lib/api/records";
import { humanize } from "@/lib/format";

export interface SearchResult {
  key: string;
  title: string;
  subtitle: string;
  /** Shown on the right, beside the arrow: what the result is (a deal's stage, "Contact", "Product"…). */
  trailing: string;
  href: string;
}

const RESULTS_PER_KIND = 5;
const TYPING_PAUSE_MS = 250;
/** Contacts and companies are searched by the backend (?q=), so only after two letters. */
const MIN_SERVER_QUERY = 2;

const matches = (needle: string, ...texts: (string | null | undefined)[]) => texts.join(" ").toLowerCase().includes(needle);

/**
 * Team review (18 Dec): one search over deals, contacts, companies, products and orders; each result opens its page.
 * Deals, products and orders are filtered from their loaded lists; contacts and companies come from the backend.
 */
export function useGlobalSearch(query: string): SearchResult[] {
  const needle = query.trim().toLowerCase();
  const [serverQuery, setServerQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setServerQuery(needle.length >= MIN_SERVER_QUERY ? needle : ""), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [needle]);

  const { data: deals } = useDeals();
  const { data: contacts } = useContacts(serverQuery || null);
  const { data: companies } = useCompanies(serverQuery || null);
  const { data: products } = useProducts();
  const { data: orders } = useOrders("");

  const dealResults = (deals ?? [])
    .filter((deal) => matches(needle, deal.number, deal.buyer_name))
    .slice(0, needle ? RESULTS_PER_KIND : 8)
    .map((deal) => ({ key: deal.id, title: deal.number, subtitle: deal.buyer_name ?? "", trailing: deal.stage === "READY_TO_CLOSE" ? "Ready" : stageLabel(deal.stage), href: `/deals/${deal.id}` }));
  // With nothing typed, the latest deals only (the pages are already in the side menu).
  if (!needle) return dealResults;

  const contactResults = serverQuery
    ? (contacts ?? []).slice(0, RESULTS_PER_KIND).map((contact) => ({ key: `contact-${contact.id}`, title: contact.full_name || contact.email || "Unnamed contact", subtitle: [contact.designation, contact.email].filter(Boolean).join(" · "), trailing: "Contact", href: `/contacts?contact=${contact.id}` }))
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

  return [...dealResults, ...contactResults, ...companyResults, ...productResults, ...orderResults];
}
