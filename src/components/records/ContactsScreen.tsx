"use client";

import { Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type Company, type Contact, useCompanies, useCompany, useContact, useContacts } from "@/lib/api/records";
import { channelLabel, countryName, formatDate, humanize, languageName } from "@/lib/format";
import { useDebounced } from "@/hooks/useDebounced";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { ExportButtons } from "@/components/ExportButtons";
import { CompanyEditor, ContactEditor } from "@/components/records/RecordEditors";
import { Button, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";

const TABS = [
  { id: "contacts", label: "Contacts" },
  { id: "companies", label: "Companies" },
] as const;

type Tab = (typeof TABS)[number]["id"];

const phoneOf = (contact: Contact) => contact.phone_e164 ?? contact.whatsapp_e164 ?? "—";
// phone_status is the backend's check of the number: only a problem is worth showing ("valid" and "unknown" are not).
const phoneProblem = (contact: Contact) => (contact.phone_status && !["valid", "unknown"].includes(contact.phone_status) ? `${humanize(contact.phone_status)} number` : null);
const locationOf = (company: Company) => [company.city, company.country_code && countryName(company.country_code)].filter(Boolean).join(", ");
// Typed text matches the city, the country name ("India") or the 2-letter code ("AE").
const isInLocation = (company: Company, needle: string) => locationOf(company).toLowerCase().includes(needle) || company.country_code?.toLowerCase() === needle;

/** One contact as a card on a phone, instead of a table that scrolls sideways. */
function ContactCard({ contact }: { contact: Contact }) {
  return (
    <>
      <p className="truncate font-medium" title={contact.full_name ?? undefined}>
        {contact.full_name ?? "—"}
      </p>
      {(contact.designation || contact.company) && <p className="text-xs text-neutral-500">{[contact.designation, contact.company?.name].filter(Boolean).join(" · ")}</p>}
      <p className="mt-2 text-sm">{[phoneOf(contact), phoneProblem(contact)].filter(Boolean).join(" · ")}</p>
      {contact.email && <p className="truncate text-sm text-neutral-600">{contact.email}</p>}
      {contact.preferred_channel && <p className="mt-1 text-xs text-neutral-500">Contact via {[channelLabel(contact.preferred_channel), contact.language && languageName(contact.language)].filter(Boolean).join(" · ")}</p>}
    </>
  );
}

function CompanyCard({ company }: { company: Company }) {
  return (
    <>
      <p className="font-medium">{company.name}</p>
      <p className="text-xs text-neutral-500">{[company.customer_type && humanize(company.customer_type), locationOf(company)].filter(Boolean).join(" · ")}</p>
    </>
  );
}

/** §20.6 contacts and companies: search, open one to edit it, add a company. */
export function ContactsScreen() {
  const linked = useSearchParams();
  // /contacts?company=<id> opens that company (#211), like ?contact=<id> opens a contact
  const [tab, setTab] = useState<Tab>(linked.get("company") ? "companies" : "contacts");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  // #182: /contacts?contact=<id> opens that contact (the link on a deal's "Probably ..." line)
  const [openId, setOpenId] = useState<string | null>(linked.get("contact") ?? linked.get("company"));
  const [isAddingCompany, setIsAddingCompany] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  // The form opens above the list: bring it into view, or a tap low on a phone's list seems to do nothing.
  useEffect(() => {
    if (openId || isAddingCompany) editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [openId, isAddingCompany]);
  const contacts = useContacts(tab === "contacts" ? query : null);
  const companies = useCompanies(tab === "companies" ? query : null);
  // The backend searches company names only, so a city or country is matched here, in the full list.
  const allCompanies = useCompanies(tab === "companies" && query ? "" : null);
  const companyRows = !query
    ? companies.data
    : companies.data &&
      allCompanies.data && [...companies.data, ...allCompanies.data.filter((company) => !companies.data!.some((match) => match.id === company.id) && isInLocation(company, query.toLowerCase()))];

  const switchTab = (next: Tab) => {
    setTab(next);
    setSearch("");
    setOpenId(null);
    setIsAddingCompany(false);
  };

  const contactColumns: Column<Contact>[] = [
    { label: "Name", cell: (contact) => contact.full_name ?? "—", sub: (contact) => [contact.designation, contact.company?.name].filter(Boolean).join(" · "), width: "30%" },
    { label: "Phone", cell: phoneOf, sub: (contact) => [phoneProblem(contact), contact.email].filter(Boolean).join(" · "), width: "34%" },
    { label: "Contact via", cell: (contact) => (contact.preferred_channel ? channelLabel(contact.preferred_channel) : "—"), sub: (contact) => contact.language && languageName(contact.language), width: "18%" },
    { label: "Added", cell: (contact) => formatDate(contact.created_at), sub: (contact) => contact.source && humanize(contact.source), width: "18%" },
  ];
  const companyColumns: Column<Company>[] = [
    { label: "Company", cell: (company) => company.name, sub: (company) => company.customer_type && humanize(company.customer_type), width: "30%" },
    { label: "Location", cell: (company) => locationOf(company) || "—", width: "20%" },
    { label: "VAT / TRN", cell: (company) => company.vat_trn ?? "—", width: "18%" },
    { label: "Website", cell: (company) => company.website ?? "—", width: "18%" },
    { label: "Added", cell: (company) => formatDate(company.created_at), width: "14%" },
  ];

  const active = tab === "contacts" ? contacts : companies;
  // An opened row is loaded on its own (GET /v1/contacts/{id}), so the form shows the contact as it is now.
  const openContact = useContact(tab === "contacts" ? openId : null);
  // #211: the opened company as it is now (GET /v1/companies/{id}); the list's row until it arrives
  const freshCompany = useCompany(tab === "companies" ? openId : null);
  const openCompany = freshCompany.data?.id === openId ? freshCompany.data : companyRows?.find((company) => company.id === openId);

  return (
    <>
      <PageHeader title="Contacts" subtitle={tab === "contacts" ? "A contact is added with its first deal" : undefined}>
        <SegmentedControl options={TABS} value={tab} onChange={switchTab} label="Records" />
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder={tab === "contacts" ? "Search name, email or phone" : "Search company, city or country"} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {tab === "companies" && (
            <Button
              onClick={() => {
                setIsAddingCompany(true);
                setOpenId(null);
              }}
            >
              <Plus className="size-4" /> Company
            </Button>
          )}
          <ExportButtons entity={tab} />
        </div>
      </div>

      <div ref={editorRef} className="mb-4 scroll-mt-4 empty:hidden">
        {tab === "contacts" &&
          openId &&
          (openContact.data?.id === openId ? (
            <ContactEditor key={openId} contact={openContact.data} onClose={() => setOpenId(null)} />
          ) : openContact.error ? (
            <ErrorState message={openContact.error.message} />
          ) : (
            <div className="h-48 animate-pulse rounded-3xl bg-neutral-100" />
          ))}
        {(openCompany || isAddingCompany) && (
          <CompanyEditor
            key={openCompany?.id ?? "new"}
            company={openCompany ?? null}
            onClose={() => {
              setOpenId(null);
              setIsAddingCompany(false);
            }}
          />
        )}
      </div>

      {active.error && !active.data ? (
        <ErrorState message={active.error.message} />
      ) : tab === "contacts" ? (
        contacts.data ? (
          <DataTable rows={contacts.data} columns={contactColumns} rowKey={(contact) => contact.id} activeKey={openId} onRowClick={(contact) => setOpenId(contact.id)} emptyText="No contacts found" mobileCard={(contact) => <ContactCard contact={contact} />} />
        ) : (
          <LoadingState />
        )
      ) : companyRows ? (
        <DataTable rows={companyRows} columns={companyColumns} rowKey={(company) => company.id} activeKey={openId} onRowClick={(company) => (setOpenId(company.id), setIsAddingCompany(false))} emptyText="No companies found" mobileCard={(company) => <CompanyCard company={company} />} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}
