"use client";

/** §20.6 contacts and companies, §20.9 orders, §20.12 exports. */
import { showToast } from "@/components/Toaster";
import { ApiError, api, unwrap, type Schemas } from "./client";
import { runAction } from "./crm";
import { revalidate, useApi } from "./use-api";

export type Contact = Schemas["ContactRow"];
export type ContactEdit = Schemas["ContactEditIn"];
/** One contact as GET /v1/contacts/{id} answers it: the row plus its expired details (#216). */
export type ContactDetail = Schemas["ContactDetailRow"];
export type ClaimDetails = Schemas["ClaimDetailsIn"];
export type Company = Schemas["CompanyRow"];
export type CompanyInput = Schemas["kx__crm__api__records__CompanyIn"];
export type ExportEntity = "deals" | "contacts" | "companies" | "orders" | "products";
export type ExportFormat = "csv" | "xlsx";

const PAGE_SIZE = 100;

/** null skips the call (the Companies tab doesn't need the contacts). */
export const useContacts = (search: string | null) =>
  useApi(search === null ? null : `contacts:${search}`, async () => unwrap(await api.GET("/v1/contacts", { params: { query: { q: search || undefined, limit: PAGE_SIZE } } })).items);

/** One contact, loaded when its row is opened (null skips the call). Under "contacts", so a save reloads it too. */
export const useContact = (id: string | null) =>
  useApi(id ? `contacts:one:${id}` : null, async () => unwrap(await api.GET("/v1/contacts/{contact_id}", { params: { path: { contact_id: id! } } })));

/** #211 (16 Dec): one company, loaded fresh when it is opened (null skips the call). Under "companies", so a save reloads it. */
export const useCompany = (id: string | null) =>
  useApi(id ? `companies:one:${id}` : null, async () => unwrap(await api.GET("/v1/companies/{company_id}", { params: { path: { company_id: id! } } })));

/** null skips the call (the Contacts tab doesn't need the companies). */
export const useCompanies = (search: string | null) =>
  useApi(search === null ? null : `companies:${search}`, async () => unwrap(await api.GET("/v1/companies", { params: { query: { q: search || undefined, limit: PAGE_SIZE } } })).items);

/** Bug 21: the contact's latest deal (GET /v1/deals?contact_id=, newest first), for the "View channel" link. */
export async function latestDealIdOf(contactId: string): Promise<string | null> {
  const { data } = await api.GET("/v1/deals", { params: { query: { contact_id: contactId, limit: 1 } } });
  return data?.items[0]?.id ?? null;
}

export const useOrders = (status: string) =>
  useApi(`orders:list:${status}`, async () => unwrap(await api.GET("/v1/orders", { params: { query: { status: status || undefined, limit: PAGE_SIZE } } })).items);

/**
 * Saves a contact, phone, email and Telegram id included (#216, 16 Dec). The problem comes back instead of a toast:
 * a detail another buyer holds answers 409 with the reason, and the editor offers "these details now belong to this
 * buyer" right there. The deal pages show the buyer's details, so they reload too.
 */
export async function saveContact(id: string, edit: ContactEdit): Promise<ApiError | null> {
  try {
    unwrap(await api.PATCH("/v1/contacts/{contact_id}", { params: { path: { contact_id: id } }, body: edit }));
  } catch (error) {
    return error instanceof ApiError ? error : new ApiError(0, "Can't reach the server");
  }
  showToast("Contact saved");
  revalidate("contacts", "deal");
  return null;
}

/**
 * #216 / #297: "these details now belong to this buyer" (a note is required). Each detail is taken off the buyer who
 * had it (kept there as an expired detail with the note) and given to this one; their deals stay where they are.
 */
export function claimDetails(id: string, body: ClaimDetails) {
  return runAction(
    async () => unwrap(await api.POST("/v1/contacts/{contact_id}/claim-details", { params: { path: { contact_id: id } }, body })),
    "The details now belong to this buyer",
    ["contacts", "deal"],
  );
}

export function createCompany(company: CompanyInput) {
  return runAction(async () => unwrap(await api.POST("/v1/companies", { body: company })), `${company.name} added`, ["companies"]);
}

export function editCompany(id: string, company: CompanyInput) {
  return runAction(async () => unwrap(await api.PATCH("/v1/companies/{company_id}", { params: { path: { company_id: id } }, body: company })), `${company.name} saved`, ["companies"]);
}

/** Saves a file the API answered with (it carries the token, so a plain link can't be used). */
export async function saveFile(response: Response, fallbackName: string) {
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const name = disposition.match(/filename="?([^";]+)"?/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  // Freed a minute later: freeing it at once can break the download of a big file in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** §20.12: a list as CSV or Excel (a salesperson only gets their own deals and orders). */
export function exportList(entity: ExportEntity, format: ExportFormat) {
  return runAction(
    async () => {
      const result = await api.GET("/v1/exports/{entity}", { params: { path: { entity }, query: { format } }, parseAs: "stream" });
      unwrap(result);
      await saveFile(result.response, `${entity}.${format}`);
      return true;
    },
    `${entity.charAt(0).toUpperCase()}${entity.slice(1)} exported`,
    [],
  );
}
