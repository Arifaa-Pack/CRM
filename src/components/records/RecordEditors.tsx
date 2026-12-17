"use client";

import { useState } from "react";
import { type Company, type CompanyInput, type ContactDetail, type ContactEdit, claimDetails, createCompany, editCompany, saveContact } from "@/lib/api/records";
import { countryName, formatDateTime, languageName } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { showToast } from "@/components/Toaster";
import { Button } from "@/components/ui";
import { can } from "@/config/roles";
import { useSession } from "@/store/session";
import { DeleteRecord } from "@/components/DeleteRecord";
import { FormCard, Select, TextArea, TextInput } from "@/components/forms";

const CHANNELS = [
  { value: "", label: "Not set" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "telegram", label: "Telegram" },
];

const DETAIL_LABEL: Record<string, string> = { phone: "Phone", email: "Email", telegram_chat_id: "Telegram", telegram: "Telegram" };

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
 * Name, designation, preferred channel, language, time zone, and (#216, 16 Dec) the buyer's phone, email and Telegram
 * id. A detail another buyer holds is refused with the reason; "These details now belong to this buyer" (a note is
 * required) moves it here and keeps it on the old buyer as expired history. The company isn't edited here (team
 * decision), and company_id is left out of the save so the contact keeps its company.
 */
export function ContactEditor({ contact, onClose }: { contact: ContactDetail; onClose: () => void }) {
  const { role } = useSession();
  const { nameOf } = useStaffNames();
  const canEditDetails = can(role, "EDIT_BUYER_DETAILS");
  const before = { phone: contact.phone_e164 ?? contact.whatsapp_e164 ?? "", email: contact.email ?? "", telegram: contact.telegram_chat_id ?? "" };
  const [form, setForm] = useState({
    full_name: contact.full_name ?? "",
    designation: contact.designation ?? "",
    preferred_channel: contact.preferred_channel ?? "",
    language: contact.language,
    timezone: contact.timezone,
    ...before,
    note: "",
  });
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  /** The reason the API gave when another buyer holds a typed detail (409), with the note for the move. */
  const [conflict, setConflict] = useState<string | null>(null);
  const [claimNote, setClaimNote] = useState("");

  // The details that changed: a new value, or null to clear one. Unchanged ones are left out of the save.
  const changedDetails = () => {
    const changed: Pick<ContactEdit, "phone" | "email" | "telegram_chat_id"> = {};
    if (!canEditDetails) return changed;
    if (form.phone.trim() !== before.phone) changed.phone = optional(form.phone);
    if (form.email.trim() !== before.email) changed.email = optional(form.email);
    if (form.telegram.trim() !== before.telegram) changed.telegram_chat_id = optional(form.telegram);
    return changed;
  };

  const save = async () => {
    const edit: ContactEdit = {
      full_name: optional(form.full_name),
      designation: optional(form.designation),
      preferred_channel: (form.preferred_channel || null) as ContactEdit["preferred_channel"],
      language: optional(form.language),
      timezone: optional(form.timezone),
      ...changedDetails(),
      note: optional(form.note),
    };
    const problem = await saveContact(contact.id, edit);
    if (!problem) return onClose();
    if (problem.status === 409) setConflict(problem.message);
    else showToast(problem.message);
  };

  const claim = async () => {
    // only the typed values move (an emptied field is a plain save, not a move)
    const typed = Object.fromEntries(Object.entries(changedDetails()).filter(([, value]) => value)) as Pick<ContactEdit, "phone" | "email" | "telegram_chat_id">;
    const result = await claimDetails(contact.id, { ...typed, note: claimNote.trim() });
    if (result) onClose();
  };

  return (
    <div className="space-y-2">
      <FormCard title={contact.full_name ?? "Contact"} submitLabel="Save" onSubmit={() => void save()} onCancel={onClose}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextInput label="Name" value={form.full_name} onChange={(event) => update({ full_name: event.target.value })} maxLength={200} />
          <TextInput label="Designation" value={form.designation} onChange={(event) => update({ designation: event.target.value })} maxLength={200} />
          <Select label="Contact via" value={form.preferred_channel} onChange={(event) => update({ preferred_channel: event.target.value })} options={CHANNELS} />
          <Select label="Language" value={form.language ?? ""} onChange={(event) => update({ language: event.target.value })} options={optionsFor(LANGUAGES, form.language ?? "", languageName)} />
          <Select label="Time zone" value={form.timezone ?? ""} onChange={(event) => update({ timezone: event.target.value })} options={optionsFor(TIME_ZONES, form.timezone ?? "", timeZoneLabel)} />
        </div>
        {canEditDetails ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <TextInput label="Phone" value={form.phone} onChange={(event) => update({ phone: event.target.value })} placeholder="+971 50 123 4567" maxLength={32} />
              <TextInput label="Email" type="email" value={form.email} onChange={(event) => update({ email: event.target.value })} maxLength={320} />
              <TextInput label="Telegram id" value={form.telegram} onChange={(event) => update({ telegram: event.target.value })} maxLength={64} />
            </div>
            {Object.keys(changedDetails()).length > 0 && (
              <TextInput label="Why it changes (kept with the old value)" value={form.note} onChange={(event) => update({ note: event.target.value })} maxLength={500} />
            )}
          </>
        ) : (
          <p className="text-sm text-neutral-600">{[before.phone, before.email].filter(Boolean).join(" · ") || "No phone or email yet"}</p>
        )}
      </FormCard>
      {conflict && (
        <div className="animate-enter panel space-y-3 p-4" role="alert">
          <p className="text-sm">{conflict}</p>
          <TextInput label="Note (required: why these details are this buyer's now)" value={claimNote} onChange={(event) => setClaimNote(event.target.value)} maxLength={500} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void claim()} disabled={claimNote.trim().length < 3}>
              These details now belong to this buyer
            </Button>
            <Button variant="secondary" onClick={() => setConflict(null)}>
              Keep them where they are
            </Button>
          </div>
        </div>
      )}
      {/* #216: what this buyer had before (expired, with the note), newest first */}
      {contact.expired_details.length > 0 && (
        <div className="panel p-4">
          <p className="text-sm font-medium">Earlier details (expired)</p>
          <ul className="mt-2 space-y-1.5 text-sm text-neutral-600">
            {contact.expired_details.map((detail, index) => (
              <li key={`${detail.kind}-${detail.at}-${index}`}>
                <span className="font-medium text-black">{DETAIL_LABEL[detail.kind] ?? detail.kind}</span> {detail.value ?? "(removed)"} · {detail.note} ·{" "}
                {detail.by_user_id ? nameOf(detail.by_user_id) : "the system"}, {formatDateTime(detail.at)}
              </li>
            ))}
          </ul>
        </div>
      )}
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
