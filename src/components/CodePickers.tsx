"use client";

import { X } from "lucide-react";
import { countryName, languageName } from "@/lib/format";
import { Field, Select } from "@/components/forms";
import { Dropdown } from "@/components/Dropdown";

/**
 * Team review (18 Dec): countries and languages are chosen from a list by name ("United Arab Emirates", "Arabic"),
 * never typed as codes ("AE", "ar"). The codes are still what is saved.
 */
/** Team review (21 Dec): every country (all ISO 3166 codes), not only the usual 25; the lists have a search box. */
export const COUNTRY_CODES = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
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

/**
 * Several codes as black name pills (× removes one) and an "Add…" list for the rest, all inside one box that looks like
 * the other input boxes (team review, 21 Dec); "Select" on the left after the chosen pills, its arrow at the box's right corner. Also used for any list
 * of codes, e.g. the user form's product categories.
 */
export function CodeList({ label, values, onChange, className, emptyText, codes, nameOf, searchable }: CodeListProps & { codes: string[]; nameOf: (code: string) => string; searchable?: boolean }) {
  const remaining = optionsOf(codes, [], nameOf).filter((option) => !values.includes(option.value));
  return (
    <Field label={label} className={className}>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-3xl border border-neutral-300 bg-neutral-50 px-1.5 py-1 transition-colors hover:border-black focus-within:border-black">
        {values.map((code) => (
          <span key={code} className="flex h-7 items-center gap-1 rounded-full bg-black pr-1 pl-3 text-sm text-white">
            {nameOf(code)}
            <button type="button" onClick={() => onChange(values.filter((item) => item !== code))} aria-label={`Remove ${nameOf(code)}`} className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-white/20">
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {values.length === 0 && emptyText && <span className="text-sm text-neutral-500">{emptyText}</span>}
        {remaining.length > 0 && (
          // Takes the rest of the row, so the text stays left and the arrow sits in the right corner.
          <div className="min-w-28 flex-1">
            <Dropdown label={`Add to ${label}`} value="" options={[{ value: "", label: "Select" }, ...remaining]} onChange={(code) => code && onChange([...values, code])} className="h-7 w-full rounded-full pr-2.5 pl-3 text-sm text-neutral-500 outline-none hover:text-black" searchable={searchable} />
          </div>
        )}
      </div>
    </Field>
  );
}

export const CountryList = (props: CodeListProps) => <CodeList {...props} codes={COUNTRY_CODES} nameOf={countryName} searchable />;
export const LanguageList = (props: CodeListProps) => <CodeList {...props} codes={LANGUAGE_CODES} nameOf={languageName} />;
