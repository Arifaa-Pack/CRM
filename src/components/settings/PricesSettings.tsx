"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { overrideFxRate, useFxRates } from "@/lib/api/admin";
import { formatDate, humanize, localIsoDate } from "@/lib/format";
import { type Column, DataTable } from "@/components/DataTable";
import { DateInput, FormCard, TextInput } from "@/components/forms";
import { Button, CAPS_LABEL, ErrorState, LoadingState } from "@/components/ui";
import { CsvButton } from "@/components/ExportButtons";
import { Dropdown } from "@/components/Dropdown";
import { FiltersButton } from "@/components/pipeline/PipelineToolbar";

/** D38: a manual rate for a day replaces that day's rate. */
function FxOverride({ onClose }: { onClose: () => void }) {
  const [currency, setCurrency] = useState("");
  const [rate, setRate] = useState("");
  const [asOf, setAsOf] = useState(() => localIsoDate());
  return (
    <FormCard title="Set a rate" submitLabel="Save rate" canSubmit={/^[A-Z]{3}$/.test(currency) && Number(rate) > 0} onCancel={onClose} onSubmit={() => void overrideFxRate(currency, rate, asOf).then((result) => result && onClose())}>
      {/* Team (26 Dec): the day takes the width its date needs ("26 Dec 2026", never "26 Dec …"); the other two share the rest. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <TextInput label="Currency" placeholder="USD" value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} maxLength={3} />
        <TextInput label="1 unit = AED" type="number" min="0" step="any" value={rate} onChange={(event) => setRate(event.target.value)} />
        <DateInput label="For the day" value={asOf} onChange={setAsOf} placeholder="Today" />
      </div>
    </FormCard>
  );
}

/** §5.4 rates are stored daily by a job (source "auto:…"); a manager's rate for a day is never replaced by it. */
const fxSourceLabel = (source: string) => (source.startsWith("auto") ? "Automatic" : source === "manual" ? "Entered by manager" : humanize(source));

/** Team (24 Dec): a rate has only its currency, so the country filter names the country (or area) that uses it. */
const CURRENCY_COUNTRY: Record<string, string> = {
  AED: "United Arab Emirates", USD: "United States", EUR: "Euro area", INR: "India", SAR: "Saudi Arabia", GBP: "United Kingdom",
  CNY: "China", LKR: "Sri Lanka", OMR: "Oman", QAR: "Qatar", KWD: "Kuwait", BHD: "Bahrain",
};
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const countryOf = (currency: string) => CURRENCY_COUNTRY[currency] ?? currencyNames.of(currency) ?? currency;

type FxRow = { currency: string; rate_to_aed: string; as_of: string; source: string };

const FX_COLUMNS: Column<FxRow>[] = [
  { label: "Currency", cell: (row) => row.currency, width: "25%" },
  // Usability review (18 Dec): every column starts on the left, so the four sit evenly (a right-aligned rate ran into Day).
  { label: "1 unit in AED", cell: (row) => <span className="tabular-nums">{row.rate_to_aed}</span>, width: "25%" },
  { label: "Day", cell: (row) => formatDate(row.as_of), width: "25%" },
  { label: "Source", cell: (row) => fxSourceLabel(row.source), width: "25%" },
];

/**
 * The currency rates quotes use (§5.4). The material-rate panels belonged to the v2 cost-based pricing: their routes
 * answer 404 in v1 (price-list mode, step 12, 16 Dec) and are gone from the API documents, so they are gone here too.
 */
export function PricesSettings({ canSeeFx }: { canSeeFx: boolean }) {
  const { data: fxRates, error } = useFxRates(canSeeFx);
  const [isSettingFx, setIsSettingFx] = useState(false);
  const [country, setCountry] = useState("");
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const rows = fxRates?.filter((row) => !country || row.currency === country);
  const countryDropdown = (className = "") => (
    <Dropdown
      label="Country"
      value={country}
      options={[{ value: "", label: "All countries" }, ...(fxRates ?? []).map((row) => ({ value: row.currency, label: `${countryOf(row.currency)} (${row.currency})` })).sort((a, b) => a.label.localeCompare(b.label))]}
      onChange={setCountry}
      className={`glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white ${country ? "text-black" : "text-neutral-600"} ${className}`}
    />
  );

  if (!canSeeFx) return <p className="text-sm text-neutral-400">Nothing to show for your role.</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-y-2">
        <h2 className={`px-1 ${CAPS_LABEL}`}>Currency rates</h2>
        <div className="flex items-center gap-2">
          {fxRates && countryDropdown("max-lg:hidden")}
          {fxRates && (
            <div className="lg:hidden">
              <FiltersButton isOpen={areFiltersOpen} count={country ? 1 : 0} onToggle={() => setAreFiltersOpen((open) => !open)} />
            </div>
          )}
          {fxRates && <CsvButton iconOnPhone fileName="currency-rates" rows={fxRates} columns={[["Currency", (row) => row.currency], ["1 unit in AED", (row) => row.rate_to_aed], ["Day", (row) => row.as_of], ["Source", (row) => fxSourceLabel(row.source)]]} />}
          {!isSettingFx && (
            // Phone and tablet (team review, 22 Dec): a round + like the other pages.
            <Button variant="secondary" aria-label="Set a rate" onClick={() => setIsSettingFx(true)} className="max-lg:size-10 max-lg:border-0 max-lg:bg-black max-lg:px-0 max-lg:text-white">
              <Plus className="size-4 lg:hidden" />
              <span className="max-lg:hidden">Set a rate</span>
            </Button>
          )}
        </div>
        {areFiltersOpen && fxRates && <div className="animate-enter w-full lg:hidden">{countryDropdown("w-full")}</div>}
      </div>
      {isSettingFx && <FxOverride onClose={() => setIsSettingFx(false)} />}
      {error && !rows ? <ErrorState message={error.message} /> : !rows ? <LoadingState /> : (
        <DataTable
          rows={rows}
          columns={FX_COLUMNS}
          rowKey={(row) => row.currency}
          minWidth={480}
          emptyText="No rate for this country"
          // No click here: the opened row only shows the day and where the rate came from.
          phoneOpenLabel=""
          // Phone and tablet (team review, 22 Dec): the currency and its rate, the day under it.
          mobileCard={(row) => (
            <>
              <p className="flex justify-between gap-3 text-sm font-semibold">
                <span>{row.currency}</span>
                <span className="tabular-nums">{row.rate_to_aed} AED</span>
              </p>
              <p className="mt-0.5 text-xs text-neutral-600">{formatDate(row.as_of)}</p>
            </>
          )}
        />
      )}
    </div>
  );
}
