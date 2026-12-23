"use client";

/**
 * 4 Dec (Bug_Fix_1 §1.1–1.2): every product line of a deal (quantity, the item's units, shipping cartons), with add,
 * edit and delete, and the picker that fixes a line "Request quote" could not price.
 */
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { can } from "@/config/roles";
import { isClosedStage } from "@/config/stages";
import { type Product, useProducts } from "@/lib/api/catalogue";
import { requestedChangesOf, useChangeRequests } from "@/lib/api/change-requests";
import type { DealDetail } from "@/lib/api/crm";
import { type DealLine, type DealLineInput, LINE_UNITS, type LineProblem, addDealLine, deleteDealLine, editDealLine, lineExtras } from "@/lib/api/deal-lines";
import { countryName, formatCount, formatDate } from "@/lib/format";
import { useSession } from "@/store/session";
import { DateInput, FormCard, Select, TextInput } from "@/components/forms";
import { Button, DetailList, Section } from "@/components/ui";
import { CountrySelect } from "@/components/CodePickers";
import { PhoneAction, PhoneOpenList } from "@/components/PhoneAccordion";

const SMALL = "press grid size-8 shrink-0 place-items-center rounded-full text-neutral-500 hover-white hover:text-black";
const itemLabel = (product: Product) => `${product.name} · ${product.sku}`;

/** The form for a new line, or for changing one (only the changed fields are sent). */
function LineForm({ deal, line, products, onClose }: { deal: DealDetail; line?: DealLine; products: Product[]; onClose: () => void }) {
  const start = {
    sku: products.find((product) => product.id === line?.product_id)?.sku ?? "",
    text: line?.product_text ?? "",
    quantity: line?.quantity ?? "",
    unit: line?.unit && LINE_UNITS.some((option) => option.value === line.unit) ? line.unit : "pcs",
    country: line?.delivery_country ?? deal.requirements[0]?.delivery_country ?? "",
    city: line?.delivery_city ?? "",
    neededBy: line?.needed_by ?? "",
    // #284: the salesperson's carton plan (units per shipping carton); saving it recounts the cartons and confirms it
    unitsPerCarton: line?.spec?.carton_units ? String(line.spec.carton_units) : "",
  };
  const [draft, setDraft] = useState(start);
  const update = (patch: Partial<typeof start>) => setDraft((current) => ({ ...current, ...patch }));
  // A line needs a product: a catalogue item or a description (422 no_product).
  const canSave = draft.sku !== "" || draft.text.trim() !== "";

  const submit = async () => {
    const full: DealLineInput = {
      product_sku: draft.sku || null,
      product_text: draft.text.trim() || null,
      quantity: draft.quantity || null,
      unit: draft.unit,
      delivery_country: draft.country.trim().toUpperCase() || null,
      delivery_city: draft.city.trim() || null,
      needed_by: draft.neededBy || null,
    };
    if (!line) return void addDealLine(deal, full).then((result) => result && onClose());
    const changes: Partial<Record<keyof typeof start, keyof DealLineInput>> = { sku: "product_sku", text: "product_text", quantity: "quantity", unit: "unit", country: "delivery_country", city: "delivery_city", neededBy: "needed_by" };
    const patch: DealLineInput = Object.fromEntries(Object.entries(changes).filter(([key]) => draft[key as keyof typeof start] !== start[key as keyof typeof start]).map(([, field]) => [field, full[field]]));
    const perCarton = Number(draft.unitsPerCarton);
    if (draft.unitsPerCarton !== start.unitsPerCarton && Number.isInteger(perCarton) && perCarton >= 1) patch.units_per_carton = perCarton;
    if (Object.keys(patch).length === 0) return onClose();
    void editDealLine(deal, line.id, patch).then((result) => result && onClose());
  };

  return (
    <FormCard title={line ? "Edit product line" : "Add a product line"} submitLabel={line ? "Save line" : "Add line"} canSubmit={canSave} onCancel={onClose} onSubmit={() => void submit()}>
      <Select label="Catalogue item" value={draft.sku} onChange={(event) => update({ sku: event.target.value })} options={[{ value: "", label: "Not picked yet" }, ...products.map((product) => ({ value: product.sku, label: itemLabel(product) }))]} />
      <TextInput label="Description (if it isn't in the catalogue)" value={draft.text} onChange={(event) => update({ text: event.target.value })} maxLength={500} />
      <div className="grid grid-cols-2 gap-3">
        <TextInput label="Quantity" type="number" min="0" step="any" value={draft.quantity} onChange={(event) => update({ quantity: event.target.value })} />
        <Select label="Unit" value={draft.unit} onChange={(event) => update({ unit: event.target.value })} options={LINE_UNITS} />
        <CountrySelect label="Country" value={draft.country} onChange={(country) => update({ country })} emptyLabel="Not set" />
        <TextInput label="City" value={draft.city} onChange={(event) => update({ city: event.target.value })} />
        <DateInput label="Needed by" className="col-span-2" value={draft.neededBy} onChange={(neededBy) => update({ neededBy })} />
        {line && (
          <TextInput
            label="Units per shipping carton"
            className="col-span-2"
            type="number"
            min="1"
            step="1"
            value={draft.unitsPerCarton}
            onChange={(event) => update({ unitsPerCarton: event.target.value })}
            placeholder="e.g. 20 (the cartons are recounted and the plan confirmed)"
          />
        )}
      </div>
    </FormCard>
  );
}

/** Asks for the optional reason, then deletes softly (the manager or the MD can restore it). */
function DeleteLine({ deal, line, onClose }: { deal: DealDetail; line: DealLine; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <FormCard title={`Delete “${line.product_text ?? "this line"}”?`} submitLabel="Delete line" onCancel={onClose} onSubmit={() => void deleteDealLine(deal, line.id, reason).then((result) => result !== undefined && onClose())}>
      <p className="text-sm text-neutral-500">It leaves the deal and the AI. The manager or the MD can restore it from Deleted items.</p>
      <TextInput label="Reason (optional)" autoFocus value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} />
    </FormCard>
  );
}

/** Every product line of the deal; staff who may edit the deal add, change or delete lines. */
/** Sent when a product form opens on the deal page, so the quote comparison closes (team review, 19 Dec). */
export const DEAL_FORM_OPENED = "deal-form-opened";

export function DealLines({ deal }: { deal: DealDetail }) {
  const { role } = useSession();
  const { data: products } = useProducts();
  // While an open request asks for another quantity, it shows on the line it is about (line 1 when it names none).
  const { data: openRequests } = useChangeRequests("open", deal.id);
  const [editing, setEditing] = useState<{ mode: "ADD" | "EDIT" | "DELETE"; lineId?: string } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  // The form opens at the top of the card, like New company on Contacts (usability review, 18 Dec), and comes into view.
  useEffect(() => {
    if (!editing) return;
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    window.dispatchEvent(new Event(DEAL_FORM_OPENED));
  }, [editing]);
  const canEdit = can(role, "EDIT_DEAL_LINES") && !isClosedStage(deal.stage);
  const lines = deal.requirements;

  const requestedFor = (line: DealLine, index: number) => {
    const request = openRequests?.find((item) => {
      const lineIds = item.fields.map((field) => field.requirement_id).filter(Boolean);
      return lineIds.length ? lineIds.includes(line.id) : index === 0;
    });
    return request && requestedChangesOf(request).quantity;
  };
  const editingLine = lines.find((line) => line.id === editing?.lineId);
  const productOf = (line: DealLine) => line.product_text ?? products?.find((product) => product.id === line.product_id)?.name ?? "—";
  const deliverTo = (line: DealLine) => [line.delivery_city, line.delivery_country && countryName(line.delivery_country)].filter(Boolean).join(", ");

  if (lines.length === 0 && !canEdit) return null;
  return (
    <Section
      title={lines.length > 1 ? `Products (${lines.length})` : "Product"}
      index={5}
      // A small button in the heading, not a full-width bar under the list (usability review, 18 Dec).
      action={
        canEdit &&
        !editing && (
          <Button variant="secondary" className="-my-2 h-8 px-3.5 text-xs" onClick={() => setEditing({ mode: "ADD" })}>
            <Plus className="size-3.5" /> Add product
          </Button>
        )
      }
    >
      <div ref={formRef} className="mb-3 scroll-mt-4 empty:hidden">
        {editing?.mode === "ADD" && <LineForm deal={deal} products={products ?? []} onClose={() => setEditing(null)} />}
        {editing?.mode === "EDIT" && editingLine && <LineForm key={editingLine.id} deal={deal} line={editingLine} products={products ?? []} onClose={() => setEditing(null)} />}
        {editing?.mode === "DELETE" && editingLine && <DeleteLine deal={deal} line={editingLine} onClose={() => setEditing(null)} />}
      </div>
      {/* Phone and tablet (team, 24 Dec): the lines as a neat tap-to-open list, like the price tiers. */}
      {lines.length > 0 && (
        <PhoneOpenList
          items={lines}
          keyOf={(line) => line.id}
          summary={(line) => (
            <>
              <span className="block line-clamp-2 text-sm font-medium wrap-break-word">{productOf(line)}</span>
              {line.quantity && <span className="block text-xs text-neutral-500">{formatCount(line.quantity)} {line.unit}</span>}
            </>
          )}
          details={(line) => {
            const { cartons, printing } = lineExtras(line);
            const requested = requestedFor(line, lines.indexOf(line));
            return {
              facts: [
                ["Quantity", line.quantity && `${formatCount(line.quantity)} ${line.unit}`],
                ["Change requested", requested?.requested],
                ["Shipping cartons", cartons],
                ["Printing", printing],
                ["Deliver to", deliverTo(line)],
                ["Needed by", line.needed_by && formatDate(line.needed_by)],
              ].filter(([, value]) => value) as [string, string][],
              actions: canEdit && (
                <>
                  <PhoneAction icon={Pencil} label={`Edit ${productOf(line)}`} onClick={() => setEditing({ mode: "EDIT", lineId: line.id })} />
                  <PhoneAction icon={Trash2} label={`Delete ${productOf(line)}`} onClick={() => setEditing({ mode: "DELETE", lineId: line.id })} />
                </>
              ),
            };
          }}
        />
      )}
      <ul className="-mt-2 divide-y divide-dashed divide-neutral-200 max-lg:hidden">
        {lines.map((line, index) => {
          const { cartons, printing } = lineExtras(line);
          const requested = requestedFor(line, index);
          return (
            <li key={line.id} className="flex items-start gap-3 py-4">
              <div className="min-w-0 flex-1">
                <DetailList
                  items={[
                    ["Product", productOf(line)],
                    [
                      "Quantity",
                      line.quantity && (
                        <span key="quantity" className="flex flex-wrap items-center gap-2">
                          {/* Usability review (18 Dec): the quantity only ("10,000 pcs"), not "= 1 × 1,200" after it. */}
                          {formatCount(line.quantity)} {line.unit}
                          {/* Real data (24 Dec): the buyer's words can be a long sentence, so a full-width box under the quantity, not a pill. */}
                          {requested && (
                            <span className="block w-full rounded-2xl bg-black/5 px-3 py-2 text-xs leading-snug">
                              <span className="font-semibold">Change requested:</span> {requested.requested}
                            </span>
                          )}
                        </span>
                      ),
                    ],
                    ["Shipping cartons", cartons],
                    // 17 Dec (§23 scenario 5): printing asked before the first quote: the quote is a Pricing needed task
                    ["Printing", printing],
                    ["Deliver to", deliverTo(line)],
                    ["Needed by", line.needed_by && formatDate(line.needed_by)],
                  ]}
                />
              </div>
              {canEdit && (
                <div className="flex shrink-0 gap-1">
                  <button type="button" aria-label={`Edit ${line.product_text ?? "line"}`} onClick={() => setEditing({ mode: "EDIT", lineId: line.id })} className={SMALL}>
                    <Pencil className="size-3.5" />
                  </button>
                  <button type="button" aria-label={`Delete ${line.product_text ?? "line"}`} onClick={() => setEditing({ mode: "DELETE", lineId: line.id })} className={SMALL}>
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {lines.length === 0 && <p className="text-sm text-neutral-500">No product on this deal yet.</p>}
    </Section>
  );
}

/**
 * §1.2: "Request quote" needs the exact catalogue item (line_not_matched: pick one of the candidates) or a quantity
 * (line_no_quantity) for one line. The line is fixed, then the quote is requested again.
 */
export function LineFixer({ deal, problem, onFixed, onClose }: { deal: DealDetail; problem: LineProblem; onFixed: () => void; onClose: () => void }) {
  const { data: products } = useProducts();
  const line = deal.requirements.find((item) => item.id === problem.lineId) ?? deal.requirements[0];
  const [sku, setSku] = useState(problem.candidates[0] ?? "");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("pcs");
  const isItem = problem.reason === "line_not_matched";
  if (!line) return null;

  const fix = async () => {
    const patch: DealLineInput = isItem ? { product_sku: sku } : { quantity, unit };
    if (await editDealLine(deal, line.id, patch, isItem ? "Catalogue item picked" : "Quantity saved")) onFixed();
  };

  return (
    <FormCard
      title={isItem ? "Pick the exact catalogue item" : "Add the quantity"}
      submitLabel={isItem ? "Use this item and request quote" : "Save and request quote"}
      canSubmit={isItem ? sku !== "" : Number(quantity) > 0}
      onCancel={onClose}
      onSubmit={() => void fix()}
    >
      <p className="text-sm text-neutral-500">
        {isItem ? `“${line.product_text ?? "This line"}” covers several catalogue items. Pick the one the buyer means.` : `“${line.product_text ?? "This line"}” has no quantity yet.`}
      </p>
      {isItem ? (
        <div className="space-y-2" role="radiogroup" aria-label="Catalogue item">
          {problem.candidates.map((candidate) => {
            const product = products?.find((item) => item.sku === candidate);
            return (
              <label key={candidate} className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors ${sku === candidate ? "border-black bg-white" : "border-neutral-200 hover-white"}`}>
                <input type="radio" name="item" checked={sku === candidate} onChange={() => setSku(candidate)} className="mt-0.5 size-4 accent-black" />
                <span>
                  <span className="block font-medium">{product?.name ?? candidate}</span>
                  <span className="block text-xs text-neutral-500">{[candidate, product?.carton_qty && `carton of ${product.carton_qty}`].filter(Boolean).join(" · ")}</span>
                </span>
              </label>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Quantity" type="number" min="0" step="any" autoFocus value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          <Select label="Unit" value={unit} onChange={(event) => setUnit(event.target.value)} options={LINE_UNITS} />
        </div>
      )}
    </FormCard>
  );
}
