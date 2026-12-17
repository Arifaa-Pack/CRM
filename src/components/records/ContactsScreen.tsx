"use client";

import { Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ROLE_LABEL, can, toRole } from "@/config/roles";
import { type StaffMember, useStaff } from "@/lib/api/crm";
import { type Company, type Contact, useCompanies, useCompany, useContact, useContacts } from "@/lib/api/records";
import { channelLabel, countryName, formatDate, humanize } from "@/lib/format";
import { useDebounced } from "@/hooks/useDebounced";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { ExportButtons } from "@/components/ExportButtons";
import { CompanyEditor, ContactEditor } from "@/components/records/RecordEditors";
import { Button, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";

const TABS = [
  { id: "contacts", label: "Contacts" },
  { id: "companies", label: "Companies" },
] as const;

type Tab = (typeof TABS)[number]["id"];

// Bug 20: inside Contacts, the internal team first, then the clients (buyers). Only manager, MD and admin may list staff (GET /v1/users).
const GROUPS = [
  { id: "team", label: "Internal team" },
  { id: "client", label: "Client" },
] as const;

type Group = (typeof GROUPS)[number]["id"];

const staffStatus = (member: StaffMember) => (!member.is_active ? "Inactive" : member.is_away ? "Away" : "Active");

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
      {contact.company && <p className="text-xs text-neutral-500">{contact.company.name}</p>}
      <p className="mt-2 text-sm">{[phoneOf(contact), phoneProblem(contact)].filter(Boolean).join(" · ")}</p>
      {contact.email && <p className="truncate text-sm text-neutral-600">{contact.email}</p>}
      {contact.preferred_channel && <p className="mt-1 text-xs text-neutral-500">Contact via {channelLabel(contact.preferred_channel)}</p>}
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
  const { role } = useSession();
  const canSeeTeam = can(role, "LIST_STAFF");
  const linked = useSearchParams();
  // /contacts?company=<id> opens that company (#211), like ?contact=<id> opens a contact
  const [tab, setTab] = useState<Tab>(linked.get("company") ? "companies" : "contacts");
  // A ?contact= link opens a client, so it starts on Client; otherwise the internal team first (bug 20).
  const [group, setGroup] = useState<Group>(canSeeTeam && !linked.get("contact") ? "team" : "client");
  const showTeam = tab === "contacts" && group === "team" && canSeeTeam;
  const showClients = tab === "contacts" && !showTeam;
  const staff = useStaff(showTeam);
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
  const contacts = useContacts(showClients ? query : null);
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
  const switchGroup = (next: Group) => {
    setGroup(next);
    setSearch("");
    setOpenId(null);
  };

  const contactColumns: Column<Contact>[] = [
    { label: "Name", cell: (contact) => contact.full_name ?? "—", sub: (contact) => contact.company?.name, width: "30%" },
    { label: "Phone", cell: phoneOf, sub: (contact) => [phoneProblem(contact), contact.email].filter(Boolean).join(" · "), width: "34%" },
    { label: "Contact via", cell: (contact) => (contact.preferred_channel ? channelLabel(contact.preferred_channel) : "—"), width: "18%" },
    { label: "Added", cell: (contact) => formatDate(contact.created_at), sub: (contact) => contact.source && humanize(contact.source), width: "18%" },
  ];
  const teamColumns: Column<StaffMember>[] = [
    { label: "Name", cell: (member) => member.full_name, sub: (member) => member.email, width: "40%" },
    { label: "Role", cell: (member) => ROLE_LABEL[toRole(member.role)], width: "30%" },
    { label: "Status", cell: staffStatus, width: "30%" },
  ];
  const teamRows = staff.data?.filter((member) => !query || member.full_name.toLowerCase().includes(query.toLowerCase()));
  const companyColumns: Column<Company>[] = [
    { label: "Company", cell: (company) => company.name, sub: (company) => company.customer_type && humanize(company.customer_type), width: "30%" },
    { label: "Location", cell: (company) => locationOf(company) || "—", width: "20%" },
    { label: "VAT / TRN", cell: (company) => company.vat_trn ?? "—", width: "18%" },
    { label: "Website", cell: (company) => company.website ?? "—", width: "18%" },
    { label: "Added", cell: (company) => formatDate(company.created_at), width: "14%" },
  ];

  const active = showClients ? contacts : showTeam ? staff : companies;
  // An opened row is loaded on its own (GET /v1/contacts/{id}), so the form shows the contact as it is now.
  const openContact = useContact(showClients ? openId : null);
  // #211: the opened company as it is now (GET /v1/companies/{id}); the list's row until it arrives
  const freshCompany = useCompany(tab === "companies" ? openId : null);
  const openCompany = freshCompany.data?.id === openId ? freshCompany.data : companyRows?.find((company) => company.id === openId);

  return (
    <>
      <PageHeader title="Contacts" subtitle={showClients ? "A contact is added with its first deal" : undefined}>
        <SegmentedControl options={TABS} value={tab} onChange={switchTab} label="Records" />
      </PageHeader>

      {tab === "contacts" && canSeeTeam && (
        <div className="mb-4">
          <SegmentedControl options={GROUPS} value={group} onChange={switchGroup} label="Who" />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder={showClients ? "Search name, email or phone" : showTeam ? "Search Name" : "Search company, city or country"} />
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
          {!showTeam && <ExportButtons entity={tab} />}
        </div>
      </div>

      <div ref={editorRef} className="mb-4 scroll-mt-4 empty:hidden">
        {showClients &&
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
      ) : showClients ? (
        contacts.data ? (
          <DataTable rows={contacts.data} columns={contactColumns} rowKey={(contact) => contact.id} activeKey={openId} onRowClick={(contact) => setOpenId(contact.id)} emptyText="No contacts found" mobileCard={(contact) => <ContactCard contact={contact} />} />
        ) : (
          <LoadingState />
        )
      ) : showTeam ? (
        teamRows ? (
          <DataTable
            rows={teamRows}
            columns={teamColumns}
            rowKey={(member) => member.id}
            emptyText="No staff found"
            mobileCard={(member) => (
              <>
                <p className="font-medium">{member.full_name}</p>
                <p className="text-xs text-neutral-500">{[ROLE_LABEL[toRole(member.role)], staffStatus(member)].join(" · ")}</p>
              </>
            )}
          />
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
