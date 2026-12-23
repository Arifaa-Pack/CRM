import { DatePicker, type DatePickerProps } from "@/components/DatePicker";
import { Dropdown } from "@/components/Dropdown";
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { Button } from "@/components/ui";

/** Glass pill fields, the same as the rest of the CRM. */
/** Input boxes: a light grey fill and a thin grey edge, so they show on the white cards; white with a black edge while typing (usability review, 18 Dec). */
const FIELD_BASE = "w-full border border-neutral-300 bg-neutral-50 px-4 text-sm outline-none transition-all placeholder:text-neutral-400 hover:border-black focus:border-black focus:bg-white";
export const INPUT = `${FIELD_BASE} h-10 rounded-full`;
export const TEXTAREA = `${FIELD_BASE} resize-y rounded-3xl py-2.5`;

/** Field labels and form titles read like the tables' headings: black bold capitals (usability review, 18 Dec). */
export const FIELD_LABEL = "text-xs font-bold tracking-wide text-black uppercase";

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className={`mb-1.5 block px-1 ${FIELD_LABEL}`}>{label}</span>
      {children}
    </label>
  );
}

export function TextInput({ label, className, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} className={className}>
      <input className={INPUT} {...props} />
    </Field>
  );
}

/** A labelled date field: our own calendar (DatePicker), in the same input box as the other fields. */
export function DateInput({ label, className, ...props }: { label: string; className?: string } & Omit<DatePickerProps, "label" | "className">) {
  return (
    <Field label={label} className={className}>
      <DatePicker {...props} label={label} className={INPUT} />
    </Field>
  );
}

export function TextArea({ label, className, ...props }: { label: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} className={className}>
      <textarea rows={3} className={TEXTAREA} {...props} />
    </Field>
  );
}

/** A labelled dropdown (the custom one, usability review 18 Dec); `onChange` gets `{ target: { value } }` like a select's event. */
export function Select({
  label,
  className,
  options,
  value,
  onChange,
  searchable,
}: {
  label: string;
  className?: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  /** A search box at the top of the list (long lists such as countries). */
  searchable?: boolean;
}) {
  return (
    <Field label={label} className={className}>
      <Dropdown label={label} value={value} options={options} onChange={(next) => onChange({ target: { value: next } })} className={INPUT} searchable={searchable} />
    </Field>
  );
}

/** A form inside a card: its fields, then Save / Cancel at the bottom. */
export function FormCard({ title, submitLabel, canSubmit = true, onSubmit, onCancel, children, plain = false, extraActions }: { title?: string; submitLabel: string; canSubmit?: boolean; onSubmit: () => void; onCancel: () => void; children: ReactNode; plain?: boolean; extraActions?: ReactNode }) {
  return (
    <form
      // `plain`: no card of its own, for a form that already sits in a panel (Mark won's side panel, team review 19 Dec).
      className={plain ? "space-y-4" : "animate-enter panel space-y-4 p-5 sm:p-6"}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) onSubmit();
      }}
    >
      {/* Left out inside a side panel, whose own title already says it. */}
      {title && <p className="text-sm font-bold tracking-wide text-black uppercase">{title}</p>}
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!canSubmit}>
          {submitLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        {/* Other actions on the same row, at the right (the user form's Reset authenticator and Unlock, 21 Dec). */}
        {/* Phone (team review, 22 Dec): the extra buttons (Reset authenticator, …) in their own row under a line, not squeezed beside Save. */}
        {extraActions && <div className="ml-auto flex flex-wrap gap-2 max-sm:mt-2 max-sm:ml-0 max-sm:w-full max-sm:border-t max-sm:border-neutral-200 max-sm:pt-4">{extraActions}</div>}
      </div>
    </form>
  );
}
