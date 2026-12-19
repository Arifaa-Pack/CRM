"use client";

import { X } from "lucide-react";
import { countryName, languageName } from "@/lib/format";
import { Field, INPUT, Select } from "@/components/forms";
import { Dropdown } from "@/components/Dropdown";

/**
 * Team review (18 Dec): countries and languages are chosen from a list by name ("United Arab Emirates", "Arabic"),
 * never typed as codes ("AE", "ar"). The codes are still what is saved.
 */
export const COUNTRY_CODES = ["AE", "SA", "OM", "QA", "KW", "BH", "IN", "PK", "BD", "LK", "NP", "EG", "JO", "LB", "IQ", "IR", "TR", "GB", "US", "CN", "SG", "MY", "KE", "NG", "ZA"];
export const LANGUAGE_CODES = ["en", "ar", "hi", "ur", "ta", "ml", "te", "bn", "fa", "fr", "ru", "zh"];

const byName = (codes: string[], nameOf: (code: string) => string) => [...codes].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

/** The usual codes, plus the current one when it is not among them, sorted by name. */
function optionsOf(codes: string[], current: string[], nameOf: (code: string) => string) {
  return byName([...new Set([...current.filter(Boolean), ...codes])], nameOf).map((code) => ({ value: code, label: nameOf(code) }));
}

interface CodeSelectProps {
  label: string;
  value: string;
  onChange: (code: string) => void;
  className?: string;
  /** The text of the empty choice; omit it when a value is required. */
  emptyLabel?: string;
}

export function CountrySelect({ label, value, onChange, className, emptyLabel }: CodeSelectProps) {
  const options = optionsOf(COUNTRY_CODES, [value], countryName);
  // Team review (19 Dec): every country list has a search box.
  return <Select label={label} className={className} value={value} onChange={(event) => onChange(event.target.value)} options={emptyLabel ? [{ value: "", label: emptyLabel }, ...options] : options} searchable />;
}

export function LanguageSelect({ label, value, onChange, className, emptyLabel }: CodeSelectProps) {
  const options = optionsOf(LANGUAGE_CODES, [value], languageName);
  return <Select label={label} className={className} value={value} onChange={(event) => onChange(event.target.value)} options={emptyLabel ? [{ value: "", label: emptyLabel }, ...options] : options} />;
}

interface CodeListProps {
  label: string;
  values: string[];
  onChange: (codes: string[]) => void;
  className?: string;
  /** Shown when nothing is chosen, e.g. "All countries". */
  emptyText?: string;
}

/** Several codes as black name pills (× removes one) and an "Add…" list for the rest. */
function CodeList({ label, values, onChange, className, emptyText, codes, nameOf, searchable }: CodeListProps & { codes: string[]; nameOf: (code: string) => string; searchable?: boolean }) {
  const remaining = optionsOf(codes, [], nameOf).filter((option) => !values.includes(option.value));
  return (
    <Field label={label} className={className}>
      <div className="flex flex-wrap items-center gap-2">
        {values.map((code) => (
          <span key={code} className="flex h-9 items-center gap-1 rounded-full bg-black pr-1.5 pl-4 text-sm text-white shadow-sm">
            {nameOf(code)}
            <button type="button" onClick={() => onChange(values.filter((item) => item !== code))} aria-label={`Remove ${nameOf(code)}`} className="press grid size-6 place-items-center rounded-full hover:bg-white/20">
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {values.length === 0 && emptyText && <span className="text-sm text-neutral-500">{emptyText}</span>}
        {remaining.length > 0 && (
          <Dropdown label={`Add to ${label}`} value="" options={[{ value: "", label: "Add…" }, ...remaining]} onChange={(code) => code && onChange([...values, code])} className={`${INPUT} w-44`} searchable={searchable} />
        )}
      </div>
    </Field>
  );
}

export const CountryList = (props: CodeListProps) => <CodeList {...props} codes={COUNTRY_CODES} nameOf={countryName} searchable />;
export const LanguageList = (props: CodeListProps) => <CodeList {...props} codes={LANGUAGE_CODES} nameOf={languageName} />;
