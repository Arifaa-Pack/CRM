"use client";

import { Pencil, Plus } from "lucide-react";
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
import { ExportButtons, ExportIconMenu } from "@/components/ExportButtons";
import { FiltersButton } from "@/components/pipeline/PipelineToolbar";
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

// 3.6 (19 Dec): a buyer who gave no name yet (often a website visitor) is named as the pipeline names them, never "—"
const contactName = (contact: Contact) => contact.full_name ?? "Buyer (name not given)";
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

/** The label column of the phone company rows: "Name", "Type", … (team review, 22 Dec, like the shared picture). */
const COMPANY_ROW_GRID = "grid grid-cols-[5.5rem_1fr] items-center gap-x-3 text-sm";

/** Phone and tablet (team review, 22 Dec): a company's details, straight under its row, and an Action line to edit it. */
function CompanyDetails({ company, onEdit }: { company: Company; onEdit: () => void }) {
  const facts: [string, string][] = [
    ["Type", company.customer_type ? humanize(company.customer_type) : "—"],
    ["Location", locationOf(company) || "—"],
    ["VAT / TRN", company.vat_trn ?? "—"],
    ["Website", company.website ?? "—"],
    ["Notes", company.notes ?? "—"],
    ["Added", formatDate(company.created_at)],
  ];
  return (
    // pl-10: lined up with the name, after the round arrow.
    <dl className={`${COMPANY_ROW_GRID} gap-y-2.5 pl-10`}>
      {facts.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-xs text-neutral-500">{label}</dt>
          <dd className="min-w-0 wrap-break-word">{value}</dd>
        </div>
      ))}
      <dt className="text-xs text-neutral-500">Action</dt>
      <dd>
        <button type="button" onClick={onEdit} aria-label="Edit company" title="Edit company" className="press grid size-9 place-items-center rounded-full border border-neutral-300 bg-white hover:border-black">
          <Pencil className="size-4" />
        </button>
      </dd>
    </dl>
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
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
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
  const nameOf = (person: Person) => (person.kind === "staff" ? personName(person.member.full_name) : contactName(person.contact));
  const allColumns: Column<Person>[] = [
    { label: "Name", cell: nameOf, width: "17%" },
    { label: "Company", cell: (person) => (person.kind === "staff" ? "—" : (person.contact.company?.name ?? "—")), width: "15%" },
    { label: "Status", cell: (person) => (person.kind === "staff" ? "Internal Team" : "Client"), sub: (person) => (person.kind === "staff" ? ROLE_LABEL[toRole(person.member.role)] : undefined), width: "14%" },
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

  // Phone and tablet (team review, 22 Dec): one simple row per person, the name and one grey line.
  const phoneRow = (name: string, line?: string | null) => (
    <>
      <p className="truncate text-sm font-semibold">{name}</p>
      {line && <p className="mt-0.5 truncate text-xs text-neutral-600">{line}</p>}
    </>
  );

  const active = listsClients ? contacts : showTeam ? staff : companies;
  // An opened row is loaded on its own (GET /v1/contacts/{id}), so the form shows the contact as it is now.
  const openContact = useContact(listsClients ? openId : null);
  // #211: the opened company as it is now (GET /v1/companies/{id}); the list's row until it arrives
  const freshCompany = useCompany(tab === "companies" ? openId : null);
  const openCompany = freshCompany.data?.id === openId ? freshCompany.data : companyRows?.find((company) => company.id === openId);

  return (
    <>
      <PageHeader title="Contacts" subtitle={listsClients ? "A contact is added with its first deal" : undefined}>
        <div className="hidden lg:block">
          <SegmentedControl options={TABS} value={tab} onChange={switchTab} label="Records" />
        </div>
      </PageHeader>

      {tab === "contacts" && canSeeTeam && (
        <div className="mb-4 hidden lg:block">
          <SegmentedControl options={GROUPS} value={group} onChange={switchGroup} label="Who" />
        </div>
      )}

      {/* Phone and tablet (team review, 22 Dec): Contacts / Companies on the left and icons only in the right corner, on one
          line: filters (All / Internal Team / Client show on a tap), download, and + to add a company. */}
      <div className="mb-4 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="mr-auto min-w-0">
            <SegmentedControl options={TABS} value={tab} onChange={switchTab} label="Records" phoneChips />
          </div>
          {tab === "contacts" && canSeeTeam && <FiltersButton isOpen={areFiltersOpen} count={group === "all" ? 0 : 1} onToggle={() => setAreFiltersOpen((open) => !open)} />}
          {!showTeam && <ExportIconMenu entity={tab} alignRight />}
          {tab === "companies" && (
            <Button aria-label="Add company" onClick={() => (setIsAddingCompany(true), setOpenId(null))} className="size-10 px-0!">
              <Plus className="size-4" />
            </Button>
          )}
        </div>
        {tab === "contacts" && canSeeTeam && areFiltersOpen && (
          <div className="animate-enter mt-2">
            <SegmentedControl options={GROUPS} value={group} onChange={switchGroup} label="Who" />
          </div>
        )}
      </div>

      <div className="mb-4 hidden flex-wrap items-center gap-2 lg:flex">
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
            mobileCard={(person) => phoneRow(nameOf(person), person.kind === "staff" ? "Internal Team" : person.contact.company?.name)}
            showMoreOnPhone
          />
        ) : (
          <LoadingState />
        )
      ) : listsClients ? (
        contacts.data ? (
          <DataTable
            rows={contacts.data}
            columns={contactColumns}
            rowKey={(contact) => contact.id}
            activeKey={openId}
            onRowClick={(contact) => setOpenId(contact.id)}
            emptyText="No contacts found"
            mobileCard={(contact) => phoneRow(contact.full_name ?? "—", contact.company?.name)}
            showMoreOnPhone
          />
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
            mobileCard={(member) => phoneRow(personName(member.full_name), ROLE_LABEL[toRole(member.role)])}
            showMoreOnPhone
          />
        ) : (
          <LoadingState />
        )
      ) : companyRows ? (
        <DataTable
          rows={companyRows}
          columns={companyColumns}
          rowKey={(company) => company.id}
          activeKey={openId}
          onRowClick={(company) => (setOpenId(company.id), setIsAddingCompany(false))}
          emptyText="No companies found"
          mobileCard={(company) => (
            <span className={COMPANY_ROW_GRID}>
              <span className="text-xs text-neutral-500">Name</span>
              {/* Team review (22 Dec): one important fact under the name, where the company is. */}
              <span className="min-w-0">
                <span className="block truncate font-semibold">{company.name}</span>
                {locationOf(company) && <span className="mt-0.5 block truncate text-xs text-neutral-600">{locationOf(company)}</span>}
              </span>
            </span>
          )}
          phoneArrowFirst
          phoneExpanded={(company) => <CompanyDetails company={company} onEdit={() => (setOpenId(company.id), setIsAddingCompany(false))} />}
          showMoreOnPhone
        />
      ) : (
        <LoadingState />
      )}
    </>
  );
}
