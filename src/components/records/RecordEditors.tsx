"use client";

import { useState } from "react";
import { type Company, type CompanyInput, type Contact, type ContactEdit, createCompany, editCompany, editContact } from "@/lib/api/records";
import { countryName, languageName } from "@/lib/format";
import { can } from "@/config/roles";
import { useSession } from "@/store/session";
import { DeleteRecord } from "@/components/DeleteRecord";
import { FormCard, Select, TextArea, TextInput } from "@/components/forms";

const CHANNELS = [
  { value: "", label: "Not set" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
];

type CustomerType = NonNullable<CompanyInput["customer_type"]>;
/** The backend accepts only these customer types (openapi-crm.json, 18 Nov). */
const CUSTOMER_TYPES: { value: CustomerType | ""; label: string }[] = [
  { value: "", label: "Not set" },
  { value: "distributor", label: "Distributor" },
  { value: "restaurant_chain", label: "Restaurant chain" },
  { value: "caterer", label: "Caterer" },
  { value: "airline", label: "Airline" },
  { value: "retailer", label: "Retailer" },
  { value: "manufacturer", label: "Manufacturer" },
  { value: "other", label: "Other" },
];

const optional = (value: string) => value.trim() || null;

/** The buyers' usual languages and time zones (UAE, GCC, India and nearby); a contact's other value stays in the list. */
const LANGUAGES = ["en", "ar", "hi", "ur", "ta", "ml", "te", "bn", "fa", "fr", "ru", "zh"];
const TIME_ZONES = ["Asia/Dubai", "Asia/Riyadh", "Asia/Qatar", "Asia/Kuwait", "Asia/Bahrain", "Asia/Muscat", "Asia/Kolkata", "Asia/Karachi", "Asia/Dhaka", "Africa/Cairo", "Europe/London", "UTC"];

/** Options for a code list, keeping the current value even when it isn't one of the usual ones. */
const optionsFor = (codes: string[], current: string, label: (code: string) => string) =>
  [{ value: "", label: "Not set" }, ...[...new Set([...(current ? [current] : []), ...codes])].map((code) => ({ value: code, label: label(code) }))];
const timeZoneLabel = (zone: string) => (zone.includes("/") ? `${zone.split("/")[1].replace(/_/g, " ")} (${zone})` : zone);

/**
 * Name, designation, preferred channel, language, time zone. Phone and email change through the deal. The company
 * isn't edited here (team decision), and company_id is left out of the save so the contact keeps its company.
 */
export function ContactEditor({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const { role } = useSession();
  const [form, setForm] = useState({
    full_name: contact.full_name ?? "",
    designation: contact.designation ?? "",
    preferred_channel: contact.preferred_channel ?? "",
    language: contact.language,
    timezone: contact.timezone,
  });
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  const save = () => {
    const edit: ContactEdit = {
      full_name: optional(form.full_name),
      designation: optional(form.designation),
      preferred_channel: (form.preferred_channel || null) as ContactEdit["preferred_channel"],
      language: optional(form.language),
      timezone: optional(form.timezone),
    };
    void editContact(contact.id, edit).then((result) => result && onClose());
  };

  return (
    <div className="space-y-2">
      <FormCard title={contact.full_name ?? "Contact"} submitLabel="Save" onSubmit={save} onCancel={onClose}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextInput label="Name" value={form.full_name} onChange={(event) => update({ full_name: event.target.value })} maxLength={200} />
          <TextInput label="Designation" value={form.designation} onChange={(event) => update({ designation: event.target.value })} maxLength={200} />
          <Select label="Contact via" value={form.preferred_channel} onChange={(event) => update({ preferred_channel: event.target.value })} options={CHANNELS} />
          <Select label="Language" value={form.language ?? ""} onChange={(event) => update({ language: event.target.value })} options={optionsFor(LANGUAGES, form.language ?? "", languageName)} />
          <Select label="Time zone" value={form.timezone ?? ""} onChange={(event) => update({ timezone: event.target.value })} options={optionsFor(TIME_ZONES, form.timezone ?? "", timeZoneLabel)} />
        </div>
        {/* Phone and email are the buyer's identity on the deal, so they aren't edited here: say where they are. */}
        <p className="text-sm text-neutral-600">
          {[contact.phone_e164 ?? contact.whatsapp_e164, contact.email].filter(Boolean).join(" · ") || "No phone or email yet"}
          <span className="text-neutral-500"> · phone and email are changed on the deal page</span>
        </p>
      </FormCard>
      {/* 4 Dec (§1.4): manager / MD, soft; a contact with open deals is refused (409 has_deals). */}
      {can(role, "DELETE_RECORDS") && <DeleteRecord kind="contact" id={contact.id} label="Contact" warning="A contact with open deals can't be deleted: close or delete those deals first." onDeleted={onClose} />}
    </div>
  );
}

/** A new company, or an existing one edited (every change is logged). */
export function CompanyEditor({ company, onClose }: { company: Company | null; onClose: () => void }) {
  const { role } = useSession();
  const [form, setForm] = useState({
    name: company?.name ?? "",
    country_code: company?.country_code ?? "",
    city: company?.city ?? "",
    // An old free-text value that isn't in the list shows as "Not set" until someone picks one.
    customer_type: (CUSTOMER_TYPES.some((option) => option.value === company?.customer_type) ? company?.customer_type : "") as CustomerType | "",
    vat_trn: company?.vat_trn ?? "",
    website: company?.website ?? "",
    notes: company?.notes ?? "",
  });
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const countryValid = form.country_code === "" || /^[A-Z]{2}$/.test(form.country_code);

  const save = () => {
    const input: CompanyInput = {
      name: form.name.trim(),
      country_code: optional(form.country_code),
      city: optional(form.city),
      customer_type: form.customer_type || null,
      vat_trn: optional(form.vat_trn),
      website: optional(form.website),
      notes: optional(form.notes),
    };
    void (company ? editCompany(company.id, input) : createCompany(input)).then((result) => result && onClose());
  };

  return (
    <div className="space-y-2">
      <FormCard title={company ? company.name : "New company"} submitLabel={company ? "Save" : "Add company"} canSubmit={form.name.trim() !== "" && countryValid} onSubmit={save} onCancel={onClose}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextInput label="Name" autoFocus={!company} value={form.name} onChange={(event) => update({ name: event.target.value })} maxLength={300} />
          <Select label="Customer type" value={form.customer_type} onChange={(event) => update({ customer_type: event.target.value as CustomerType | "" })} options={CUSTOMER_TYPES} />
          <TextInput label={`Country code (e.g. AE)${/^[A-Z]{2}$/.test(form.country_code) ? ` · ${countryName(form.country_code)}` : ""}`} placeholder="AE" value={form.country_code} onChange={(event) => update({ country_code: event.target.value.toUpperCase() })} maxLength={2} />
          <TextInput label="City" value={form.city} onChange={(event) => update({ city: event.target.value })} maxLength={200} />
          <TextInput label="VAT / TRN" value={form.vat_trn} onChange={(event) => update({ vat_trn: event.target.value })} maxLength={64} />
          <TextInput label="Website" value={form.website} onChange={(event) => update({ website: event.target.value })} maxLength={500} />
        </div>
        <TextArea label="Notes" rows={2} value={form.notes} onChange={(event) => update({ notes: event.target.value })} maxLength={4000} />
      </FormCard>
      {company && can(role, "DELETE_RECORDS") && <DeleteRecord kind="company" id={company.id} label="Company" onDeleted={onClose} />}
    </div>
  );
}
