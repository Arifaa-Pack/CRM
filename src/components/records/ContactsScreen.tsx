"use client";

import { Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { ROLE_LABEL, can, toRole } from "@/config/roles";
import { type StaffMember, useStaff } from "@/lib/api/crm";
import { type Company, type Contact, latestDealIdOf, useCompanies, useCompany, useContact, useContacts } from "@/lib/api/records";
import { channelLabel, contactSourceLabel, countryName, formatDate, humanize, personName, phoneStatusLabel } from "@/lib/format";
import { useDebounced } from "@/hooks/useDebounced";
import { useSession } from "@/store/session";
import { showToast } from "@/components/Toaster";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { ExportButtons } from "@/components/ExportButtons";
import { CompanyEditor, ContactEditor } from "@/components/records/RecordEditors";
import { UserEditor } from "@/components/settings/UsersSettings";
import { useStaffAccounts } from "@/lib/api/admin";
import { Button, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";

const TABS = [
  { id: "contacts", label: "Contacts" },
  { id: "companies", label: "Companies" },
] as const;

type Tab = (typeof TABS)[number]["id"];

// Bug 20: Contacts lists everyone first (staff and clients); Internal team and Client filter it. Only manager, MD and
// admin may list staff (GET /v1/users), so a salesperson sees the clients only, with no filter.
const GROUPS = [
  { id: "all", label: "All" },
  { id: "team", label: "Internal Team" },
  { id: "client", label: "Client" },
] as const;

type Group = (typeof GROUPS)[number]["id"];

/** One row of the "All" list: a staff member or a client. */
type Person = { kind: "staff"; member: StaffMember } | { kind: "client"; contact: Contact };

const staffStatus = (member: StaffMember) => (!member.is_active ? "Inactive" : member.is_away ? "Away" : "Active");

const phoneOf = (contact: Contact) => contact.phone_e164 ?? contact.whatsapp_e164 ?? "—";
// phone_status is the backend's check of the number: only a problem is worth showing ("valid" and "unknown" are not).
const phoneProblem = (contact: Contact) => phoneStatusLabel(contact.phone_status);
const locationOf = (company: Company) => [company.city, company.country_code && countryName(company.country_code)].filter(Boolean).join(", ");
// Typed text matches the city, the country name ("India") or the 2-letter code ("AE").
const isInLocation = (company: Company, needle: string) => locationOf(company).toLowerCase().includes(needle) || company.country_code?.toLowerCase() === needle;

/** Bug 21: opens the contact's latest deal at its Activity chat (the conversation on their channel). */
function ViewChannelLink({ contactId }: { contactId: string }) {
  const router = useRouter();
  const open = async (event: MouseEvent) => {
    event.stopPropagation(); // the row itself opens the contact's form
    const dealId = await latestDealIdOf(contactId);
    if (dealId) router.push(`/deals/${dealId}#activity`);
    else showToast("No deal for this contact yet");
  };
  return (
    <button type="button" onClick={(event) => void open(event)} className="press text-xs font-medium text-neutral-600 underline underline-offset-2 hover:text-black">
      View channel
    </button>
  );
}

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
      <div className="mt-1">
        <ViewChannelLink contactId={contact.id} />
      </div>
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
  const { role, user } = useSession();
  const canSeeTeam = can(role, "LIST_STAFF");
  const linked = useSearchParams();
  // /contacts?company=<id> opens that company (#211), like ?contact=<id> opens a contact
  const [tab, setTab] = useUrlTab<Tab>("tab", linked.get("company") ? "companies" : "contacts", TABS.map((item) => item.id));
  const [group, setGroup] = useUrlTab<Group>("who", "all", GROUPS.map((item) => item.id));
  const showAll = tab === "contacts" && group === "all" && canSeeTeam;
  const showTeam = tab === "contacts" && group === "team" && canSeeTeam;
  // The clients are listed on Client, and on All with the staff.
  const listsClients = tab === "contacts" && !showTeam;
  const staff = useStaff(showAll || showTeam);
  // Team review (19 Dec): a team member's row opens their form too (the same form as Settings > Users).
  const staffAccounts = useStaffAccounts(showAll || showTeam);
  const [openStaffId, setOpenStaffId] = useState<string | null>(null);
  const openStaff = staffAccounts.data?.find((account) => account.id === openStaffId);
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  // #182: /contacts?contact=<id> opens that contact (the link on a deal's "Probably ..." line)
  const [openId, setOpenId] = useState<string | null>(linked.get("contact") ?? linked.get("company"));
  const [isAddingCompany, setIsAddingCompany] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  // The form opens above the list: bring it into view, or a tap low on a phone's list seems to do nothing.
  useEffect(() => {
    if (openId || openStaffId || isAddingCompany) editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [openId, openStaffId, isAddingCompany]);
  const contacts = useContacts(listsClients ? query : null);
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
    // Team review (19 Dec): no ✓✓ beside the name, and the email in its own column.
    // Team review (21 Dec): the company in its own column, not under the name.
    { label: "Name", cell: (contact) => contact.full_name ?? "—", width: "18%" },
    { label: "Company", cell: (contact) => contact.company?.name ?? "—", width: "16%" },
    { label: "Phone", cell: phoneOf, sub: (contact) => phoneProblem(contact), width: "16%" },
    { label: "Email", cell: (contact) => contact.email ?? "—", width: "20%" },
    { label: "Contact via", cell: (contact) => (contact.preferred_channel ? channelLabel(contact.preferred_channel) : "—"), sub: (contact) => <ViewChannelLink contactId={contact.id} />, width: "15%" },
    { label: "Added", cell: (contact) => formatDate(contact.created_at), sub: (contact) => contact.source && contactSourceLabel(contact.source), width: "15%" },
  ];
  const teamColumns: Column<StaffMember>[] = [
    { label: "Name", cell: (member) => personName(member.full_name), width: "28%" },
    { label: "Email", cell: (member) => member.email, width: "32%" },
    { label: "Role", cell: (member) => ROLE_LABEL[toRole(member.role)], width: "20%" },
    { label: "Status", cell: staffStatus, width: "20%" },
  ];
  const teamRows = staff.data?.filter((member) => !query || member.full_name.toLowerCase().includes(query.toLowerCase()));
  const nameOf = (person: Person) => (person.kind === "staff" ? personName(person.member.full_name) : (person.contact.full_name ?? "—"));
  const allColumns: Column<Person>[] = [
    { label: "Name", cell: nameOf, width: "17%" },
    { label: "Company", cell: (person) => (person.kind === "staff" ? "—" : (person.contact.company?.name ?? "—")), width: "15%" },
    { label: "Type", cell: (person) => (person.kind === "staff" ? "Internal Team" : "Client"), sub: (person) => (person.kind === "staff" ? ROLE_LABEL[toRole(person.member.role)] : undefined), width: "14%" },
    {
      label: "Phone",
      cell: (person) => (person.kind === "staff" ? (person.member.phone_e164 ?? "—") : phoneOf(person.contact)),
      sub: (person) => (person.kind === "staff" ? undefined : phoneProblem(person.contact)),
      width: "16%",
    },
    { label: "Email", cell: (person) => (person.kind === "staff" ? person.member.email : (person.contact.email ?? "—")), width: "22%" },
    {
      label: "Contact via",
      cell: (person) => (person.kind === "client" && person.contact.preferred_channel ? channelLabel(person.contact.preferred_channel) : "—"),
      sub: (person) => (person.kind === "client" ? <ViewChannelLink contactId={person.contact.id} /> : undefined),
      width: "16%",
    },
  ];
  const allRows: Person[] | undefined =
    contacts.data && (teamRows || staff.error) ? [...(teamRows ?? []).map((member) => ({ kind: "staff" as const, member })), ...contacts.data.map((contact) => ({ kind: "client" as const, contact }))] : undefined;
  const companyColumns: Column<Company>[] = [
    { label: "Company", cell: (company) => company.name, sub: (company) => company.customer_type && humanize(company.customer_type), width: "30%" },
    { label: "Location", cell: (company) => locationOf(company) || "—", width: "20%" },
    { label: "VAT / TRN", cell: (company) => company.vat_trn ?? "—", width: "18%" },
    { label: "Website", cell: (company) => company.website ?? "—", width: "18%" },
    { label: "Added", cell: (company) => formatDate(company.created_at), width: "14%" },
  ];

  const active = listsClients ? contacts : showTeam ? staff : companies;
  // An opened row is loaded on its own (GET /v1/contacts/{id}), so the form shows the contact as it is now.
  const openContact = useContact(listsClients ? openId : null);
  // #211: the opened company as it is now (GET /v1/companies/{id}); the list's row until it arrives
  const freshCompany = useCompany(tab === "companies" ? openId : null);
  const openCompany = freshCompany.data?.id === openId ? freshCompany.data : companyRows?.find((company) => company.id === openId);

  return (
    <>
      <PageHeader title="Contacts" subtitle={listsClients ? "A contact is added with its first deal" : undefined}>
        <SegmentedControl options={TABS} value={tab} onChange={switchTab} label="Records" />
      </PageHeader>

      {tab === "contacts" && canSeeTeam && (
        <div className="mb-4">
          <SegmentedControl options={GROUPS} value={group} onChange={switchGroup} label="Who" />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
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
        {(showAll || showTeam) && openStaff && staffAccounts.data && (
          <UserEditor key={openStaff.id} account={openStaff} staff={staffAccounts.data} canManage={can(role, "MANAGE_USERS")} selfId={user?.id} onClose={() => setOpenStaffId(null)} />
        )}
        {listsClients &&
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
      ) : showAll ? (
        allRows ? (
          <DataTable
            rows={allRows}
            columns={allColumns}
            rowKey={(person) => `${person.kind}-${person.kind === "staff" ? person.member.id : person.contact.id}`}
            activeKey={openId ? `client-${openId}` : openStaffId ? `staff-${openStaffId}` : null}
            // A client opens their contact form, a team member their staff form.
            onRowClick={(person) => (person.kind === "client" ? (setOpenStaffId(null), setOpenId(person.contact.id)) : (setOpenId(null), setOpenStaffId(person.member.id)))}
            emptyText="No contacts found"
            mobileCard={(person) =>
              person.kind === "client" ? (
                <ContactCard contact={person.contact} />
              ) : (
                <>
                  <p className="font-medium">{personName(person.member.full_name)}</p>
                  <p className="text-xs text-neutral-500">{["Internal Team", ROLE_LABEL[toRole(person.member.role)], staffStatus(person.member)].join(" · ")}</p>
                </>
              )
            }
          />
        ) : (
          <LoadingState />
        )
      ) : listsClients ? (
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
            activeKey={openStaffId}
            onRowClick={(member) => setOpenStaffId(member.id)}
            emptyText="No staff found"
            mobileCard={(member) => (
              <>
                <p className="font-medium">{personName(member.full_name)}</p>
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
