"use client";

import { History, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { type PriceTier, type Product, addPriceTier, editPriceTier, removePriceTier, usePriceTiers } from "@/lib/api/catalogue";
import type { ApiError } from "@/lib/api/client";
import { formatCount, formatDate, formatMoney } from "@/lib/format";
import { DateInput, INPUT, TextInput } from "@/components/forms";
import { TABLE_BODY, TABLE_CARD, TABLE_HEAD_ROW } from "@/components/DataTable";
import { Button } from "@/components/ui";
import { PhoneAction, PhoneOpenList } from "@/components/PhoneAccordion";

import { InlineLoading } from "@/components/PageSpinner";
interface TierDraft {
  minQty: string;
  maxQty: string;
  listPrice: string;
  minPrice: string;
  /** Only when adding a tier (PriceTierIn.valid_from); empty = from now. */
  validFrom: string;
}

const TIER_STATUS = { current: "Current", scheduled: "Starts later", superseded: "Old" } as const;

const EMPTY_DRAFT: TierDraft = { minQty: "", maxQty: "", listPrice: "", minPrice: "", validFrom: "" };
const draftOf = (tier: PriceTier): TierDraft => ({ minQty: tier.min_qty, maxQty: tier.max_qty ?? "", listPrice: tier.list_price, minPrice: tier.min_price ?? "", validFrom: "" });
/**
 * Only the API document's rules (PriceTierIn): From qty and List price required, every number above 0. How To qty
 * compares with From qty is left to the backend, whose refusal shows as a toast.
 */
const isAboveZero = (value: string) => Number(value) > 0;
const isValid = (draft: TierDraft) =>
  isAboveZero(draft.minQty) && isAboveZero(draft.listPrice) && (!draft.maxQty || isAboveZero(draft.maxQty)) && (!draft.minPrice || isAboveZero(draft.minPrice));

/** An existing tier changed in its own row (its start date stays). */
function TierInputs({ draft, onChange }: { draft: TierDraft; onChange: (draft: TierDraft) => void }) {
  const field = (key: keyof TierDraft, label: string) => (
    <input type="number" min="0" step="any" value={draft[key]} onChange={(event) => onChange({ ...draft, [key]: event.target.value })} placeholder={label} aria-label={label} className={INPUT} />
  );
  return (
    <>
      <td className="px-1 py-1.5">{field("minQty", "From")}</td>
      <td className="px-1 py-1.5">{field("maxQty", "To")}</td>
      <td className="px-1 py-1.5">{field("minPrice", "Minimum")}</td>
      <td className="px-1 py-1.5">{field("listPrice", "Maximum")}</td>
      <td className="px-1 py-1.5">
        <span className="px-2 text-neutral-400">—</span>
      </td>
    </>
  );
}

/** §20.7 the quantity tiers of one product: list price and the minimum the AI may go to. Manager (MFA) edits. */
export function PriceTiers({ product, canEdit }: { product: Product; canEdit: boolean }) {
  const [showOld, setShowOld] = useState(false);
  const { data: tiers } = usePriceTiers(product.id, showOld);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<TierDraft>(EMPTY_DRAFT);
  // #212: the tier a save overlapped (422 tier_overlap names it), marked until the next save
  const [overlapId, setOverlapId] = useState<string | null>(null);

  const startEdit = (id: string, next: TierDraft) => {
    setEditingId(id);
    setDraft(next);
  };
  const stopEdit = () => setEditingId(null);

  const save = async () => {
    const values = { min_qty: draft.minQty, max_qty: draft.maxQty || null, list_price: draft.listPrice, min_price: draft.minPrice || null };
    const tier = tiers?.find((item) => item.id === editingId);
    setOverlapId(null);
    const markOverlap = (error: ApiError) => setOverlapId(error.reason === "tier_overlap" && error.details.tier_id ? String(error.details.tier_id) : null);
    const result = tier
      ? await editPriceTier(tier, values, markOverlap)
      : await addPriceTier(product, { ...values, valid_from: draft.validFrom ? new Date(`${draft.validFrom}T00:00:00`).toISOString() : null }, markOverlap);
    if (result) stopEdit();
  };

  if (!tiers) return <InlineLoading />;

  const tierField = (key: "minQty" | "maxQty" | "listPrice" | "minPrice", label: string) => (
    <TextInput label={label} type="number" min="0" step="any" value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
  );

  const editActions = (
    // Usability review (18 Dec): small buttons stacked in the column, so Save and Cancel never run past the table's edge.
    <td className="px-1 py-1.5">
      <div className="flex flex-col items-stretch gap-1">
        <button disabled={!isValid(draft)} onClick={() => void save()} className="press h-8 rounded-full bg-black px-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">
          Save
        </button>
        <button onClick={stopEdit} className="press h-8 rounded-full px-3 text-xs font-bold text-neutral-600 hover-white hover:text-black">
          Cancel
        </button>
      </div>
    </td>
  );

  return (
    <div>
      {/* Phone and tablet (team, 23 Dec): the tiers as a list; a tap opens the prices, with Edit and Remove. */}
      <PhoneOpenList
        items={tiers}
        keyOf={(tier) => tier.id}
        summary={(tier) => (
          <span className={`block text-sm font-medium tabular-nums ${tier.status === "superseded" ? "text-neutral-400" : ""}`}>
            {formatCount(tier.min_qty)} – {tier.max_qty ? formatCount(tier.max_qty) : "and up"}
            {tier.status && tier.status !== "current" && <span className="block text-xs font-semibold">{TIER_STATUS[tier.status]}</span>}
            {tier.id === overlapId && <span className="block text-xs font-semibold">Overlaps the tier you saved</span>}
          </span>
        )}
        details={(tier) => ({
          facts: [
            ["Minimum", tier.min_price ? formatMoney(tier.min_price, tier.currency) : "—"],
            ["Maximum", formatMoney(tier.list_price, tier.currency)],
            ["Valid from", formatDate(tier.valid_from)],
          ],
          actions: canEdit && tier.status !== "superseded" && (
            <>
              <PhoneAction icon={Pencil} label="Edit tier" onClick={() => startEdit(tier.id, draftOf(tier))} />
              <PhoneAction icon={Trash2} label="Remove tier" onClick={() => void removePriceTier(tier)} />
            </>
          ),
        })}
      />
      {tiers.length === 0 && editingId !== "new" && <p className="px-1 py-2 text-sm text-neutral-500 lg:hidden">No price tiers yet</p>}
      <div className={`${TABLE_CARD} max-lg:hidden`}>
      <table className="table-hover w-full min-w-[560px] table-fixed text-sm">
        <thead>
          <tr className={TABLE_HEAD_ROW}>
            <th className="px-3 py-3">From</th>
            <th className="px-3 py-3">To</th>
            <th className="px-3 py-3">Minimum</th>
            <th className="px-3 py-3">Maximum</th>
            <th className="px-3 py-3">Valid From</th>
            <th className="w-24 px-3 py-3" />
          </tr>
        </thead>
        <tbody className={TABLE_BODY}>
          {tiers.map((tier) =>
            editingId === tier.id ? (
              <tr key={tier.id}>
                <TierInputs draft={draft} onChange={setDraft} />
                {editActions}
              </tr>
            ) : (
              <tr key={tier.id} className={`group ${tier.status === "superseded" ? "text-neutral-400" : ""} ${tier.id === overlapId ? "bg-black/[0.06] outline-2 outline-black" : ""}`}>
                <td className="px-3 py-3 tabular-nums">
                  {formatCount(tier.min_qty)}
                  {tier.id === overlapId && <span className="block text-xs font-semibold">Overlaps the tier you saved</span>}
                </td>
                <td className="px-3 py-3 tabular-nums">{tier.max_qty ? formatCount(tier.max_qty) : "and up"}</td>
                {/* Minimum = the floor price, Maximum = the list price (team review, 18 Dec: they were swapped). */}
                <td className="px-3 py-3 tabular-nums">{tier.min_price ? formatMoney(tier.min_price, tier.currency) : "—"}</td>
                <td className="px-3 py-3 font-medium tabular-nums">{formatMoney(tier.list_price, tier.currency)}</td>
                {/* The whole tier's start date, not just the minimum's. */}
                <td className="px-3 py-3 whitespace-nowrap text-neutral-500">
                  {formatDate(tier.valid_from)}
                  {/* CRM-14: which version of the price list the tier belongs to. */}
                  {tier.status && tier.status !== "current" && <span className={`block text-xs whitespace-nowrap ${tier.status === "scheduled" ? "font-semibold text-black" : ""}`}>{TIER_STATUS[tier.status]}</span>}
                </td>
                <td className="px-3 py-3 text-right">
                  {canEdit && tier.status !== "superseded" && (
                    <span className="whitespace-nowrap">
                      <button onClick={() => startEdit(tier.id, draftOf(tier))} aria-label="Edit tier" className="press rounded-full p-2 hover-white">
                        <Pencil className="size-3.5" />
                      </button>
                      <button onClick={() => void removePriceTier(tier)} aria-label="Remove tier" className="press rounded-full p-2 hover-white">
                        <Trash2 className="size-3.5" />
                      </button>
                    </span>
                  )}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {tiers.length === 0 && editingId !== "new" && <p className="px-3 py-4 text-sm text-neutral-500">No price tiers yet</p>}
      </div>
      {/* Usability review (18 Dec): a new tier opens a form like the Quoting tab's Edit: labelled boxes, then Save and Cancel.
          Only a new tier takes a start date (PriceTierIn.valid_from; empty = now). */}
      {/* On a phone and tablet an existing tier is edited in this form too (the table that edits in place is hidden). */}
      {editingId !== null && (
        <form
          className={`animate-enter mt-4 space-y-4 ${editingId === "new" ? "" : "lg:hidden"}`}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {tierField("minQty", "From")}
            {tierField("maxQty", "To")}
            {tierField("minPrice", "Minimum")}
            {tierField("listPrice", "Maximum")}
            {editingId === "new" && <DateInput label="Valid from" value={draft.validFrom} onChange={(validFrom) => setDraft({ ...draft, validFrom })} placeholder="Now" />}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!isValid(draft)}>
              Save
            </Button>
            <Button type="button" variant="secondary" onClick={stopEdit}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {canEdit && editingId === null && (
          <Button variant="secondary" onClick={() => startEdit("new", EMPTY_DRAFT)}>
            <Plus className="size-4" /> Add tier
          </Button>
        )}
        <Button variant="secondary" aria-pressed={showOld} onClick={() => setShowOld((value) => !value)}>
          <History className="size-4" /> {showOld ? "Hide old prices" : "Show old prices"}
        </Button>
      </div>
    </div>
  );
}
