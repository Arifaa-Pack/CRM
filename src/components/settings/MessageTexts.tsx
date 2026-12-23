"use client";

import { History, Languages, RotateCcw } from "lucide-react";
import { useState } from "react";
import { TEXT_GROUPS, type TextChangeOut, type TextOut, resetText, saveText, translateMissing, useTextHistory, useTexts } from "@/lib/api/texts";
import { formatDateTime, humanize } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { type Column, DataTable } from "@/components/DataTable";
import { TEXTAREA } from "@/components/forms";
import { SideDrawer } from "@/components/SideDrawer";
import { Button, ErrorState, LoadingState, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";

import { InlineLoading } from "@/components/PageSpinner";
type Group = (typeof TEXT_GROUPS)[number]["id"];

const LANGUAGE_NAMES: Record<string, string> = { ar: "Arabic", hi: "Hindi", ta: "Tamil", zh: "Chinese", si: "Sinhala" };
/** In words, so the state never depends on colour alone. */
const STATUS_WORDS: Record<string, string> = {
  "built-in": "Built-in",
  edited: "Edited",
  translated: "Translated",
  outdated: "Old text still sent",
  missing: "English sent",
};
const NEEDS_ATTENTION = ["outdated", "missing"];

const nameOf = (text: TextOut) => humanize(text.key.split(".").at(-1) ?? text.key);
/** The languages column in a few words: what needs translating, if anything. */
const languagesOf = (text: TextOut) => {
  if (text.group === "staff") return "English only";
  const waiting = text.languages.filter((language) => NEEDS_ATTENTION.includes(language.status)).length;
  return waiting ? `${waiting} to translate` : "All translated";
};
const statusOf = (text: TextOut) => (text.en !== text.builtin_en ? "Edited" : "Built-in");
const placeholdersIn = (text: string) => new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
/** A history entry's text, whichever key the backend used. */
const textOf = (value: Record<string, unknown> | null) => String(value?.text ?? value?.en ?? Object.values(value ?? {}).find((item) => typeof item === "string") ?? "");

/** The backend's note without its ticket tag in front ("#188 (15 Dec): …"), as plain words (team, 23 Dec). */
const noteOf = (note: string | null | undefined) => {
  const words = (note ?? "").replace(/^\s*(#\d+|[A-Z]+-\d+)(\s*\([^)]*\))?\s*:\s*/, "");
  return words && words[0].toUpperCase() + words.slice(1);
};

function LanguageChips({ text }: { text: TextOut }) {
  if (text.group === "staff") return <p className="text-xs font-medium text-neutral-600">English only</p>;
  return (
    <>
    {/* Phone and tablet (team, 23 Dec): one language a line, its state at the right, instead of a crowd of pills. */}
    <ul className="divide-y divide-dashed divide-neutral-200 rounded-2xl bg-white px-4 py-1 ring-1 ring-black/5 lg:hidden">
      {text.languages.map((language) => (
        <li key={language.language} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className="text-neutral-600">{LANGUAGE_NAMES[language.language] ?? language.language.toUpperCase()}</span>
          <span className={NEEDS_ATTENTION.includes(language.status) ? "font-semibold" : "font-medium"}>{STATUS_WORDS[language.status] ?? humanize(language.status)}</span>
        </li>
      ))}
    </ul>
    <div className="flex flex-wrap gap-1.5 max-lg:hidden">
      {text.languages.map((language) => (
        <span
          key={language.language}
          title={language.text ?? undefined}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${NEEDS_ATTENTION.includes(language.status) ? "bg-black text-white" : "bg-black/5 text-neutral-700"}`}
        >
          {LANGUAGE_NAMES[language.language] ?? language.language.toUpperCase()} · {STATUS_WORDS[language.status] ?? humanize(language.status)}
        </span>
      ))}
    </div>
    </>
  );
}

function TextHistory({ textKey }: { textKey: string }) {
  const { data: changes } = useTextHistory(textKey);
  const { nameOf } = useStaffNames();
  if (!changes) return <InlineLoading />;
  if (changes.length === 0) return <p className="text-sm text-neutral-400">No changes yet</p>;
  return (
    <ul className="divide-y divide-dashed divide-neutral-200">
      {changes.map((change: TextChangeOut) => (
        <li key={`${change.at}-${change.action}`} className="space-y-1 py-3 text-sm">
          <p className="text-xs text-neutral-500">
            {formatDateTime(change.at)} · {change.actor_type === "staff" ? nameOf(change.actor_id) : humanize(change.actor_type)} · {humanize(change.action.split(".").at(-1) ?? change.action)}
          </p>
          {change.before && <p className="text-neutral-400 line-through">{textOf(change.before)}</p>}
          {change.after && <p>{textOf(change.after)}</p>}
        </li>
      ))}
    </ul>
  );
}

/** One text opened in the side drawer: edit the English (placeholders must stay), go back to the built-in wording, or read its history. */
function TextEditor({ text, canEdit }: { text: TextOut; canEdit: boolean }) {
  const { nameOf } = useStaffNames();
  const [draft, setDraft] = useState(text.en);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const used = placeholdersIn(draft);
  const missing = text.placeholders.filter((name) => !used.has(name));
  const unknown = [...used].filter((name) => !text.placeholders.includes(name));
  const canSave = canEdit && draft.trim() !== "" && draft !== text.en && missing.length === 0 && unknown.length === 0;
  const isEdited = text.en !== text.builtin_en;

  return (
    <div className="space-y-4">
      <LanguageChips text={text} />
      <textarea value={draft} onChange={(event) => setDraft(event.target.value)} disabled={!canEdit} rows={4} maxLength={2000} aria-label="English text" className={TEXTAREA} />

      {/* Team review (21 Dec): no "Keep these" line; it only says something when a placeholder was removed. */}
      {missing.length > 0 && <p className="text-xs font-medium">Put back: {missing.map((name) => `{${name}}`).join(", ")}</p>}
      {unknown.length > 0 && <p className="text-xs font-medium">Not allowed here: {unknown.map((name) => `{${name}}`).join(", ")}</p>}

      <div className="flex flex-wrap gap-2">
        {canEdit && (
          <Button disabled={!canSave} onClick={() => void saveText(text.key, draft.trim(), text.group !== "staff")}>
            Save
          </Button>
        )}
        {canEdit && isEdited && (
          <Button variant="secondary" onClick={() => void resetText(text.key)}>
            <RotateCcw className="size-4" /> Back to built-in
          </Button>
        )}
        <Button variant="secondary" onClick={() => setIsHistoryOpen((open) => !open)}>
          <History className="size-4" /> History
        </Button>
      </div>
      {isEdited && <p className="text-xs text-neutral-500">Built-in: {text.builtin_en}</p>}
      {text.updated_at && (
        <p className="text-xs text-neutral-400">
          Last changed {formatDateTime(text.updated_at)}
          {text.updated_by && ` by ${nameOf(text.updated_by)}`}
        </p>
      )}
      {isHistoryOpen && <TextHistory textKey={text.key} />}
    </div>
  );
}

/** §5.2 the wording of the AI's fixed phrases, buyer messages and staff alerts. Legal and opt-out wording isn't here. */
export function MessageTexts({ canEdit }: { canEdit: boolean }) {
  const { data: texts, error } = useTexts(true);
  const [group, setGroup] = useUrlTab<Group>("group", "ai", TEXT_GROUPS.map((item) => item.id));
  const [openKey, setOpenKey] = useState<string | null>(null);

  if (error && !texts) return <ErrorState message={error.message} />;
  if (!texts) return <LoadingState />;

  const visible = texts.filter((text) => text.group === group);
  const untranslated = texts.filter((text) => text.languages.some((language) => NEEDS_ATTENTION.includes(language.status))).length;
  const openText = texts.find((text) => text.key === openKey);
  // Team review (21 Dec): a table like the other pages; a row opens its text in the side drawer.
  const columns: Column<TextOut>[] = [
    { label: "Name", cell: (text) => nameOf(text), width: "45%" },
    { label: "Languages", cell: languagesOf, width: "30%" },
    { label: "Status", cell: (text) => statusOf(text), width: "25%" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl options={TEXT_GROUPS} value={group} onChange={(next) => (setGroup(next), setOpenKey(null))} label="Group" phoneChips />
        {/* Always there for editors (CRM_API.md §5.2): the backend also translates built-in texts our count can't see. */}
        {canEdit && (
          <Button variant="secondary" onClick={() => void translateMissing()}>
            <Languages className="size-4" /> Translate missing{untranslated > 0 && ` (${untranslated})`}
          </Button>
        )}
      </div>

      <DataTable rows={visible} columns={columns} rowKey={(text) => text.key} activeKey={openKey} onRowClick={(text) => (setOpenKey(text.key), window.scrollTo({ top: 0, behavior: "smooth" }))} minWidth={640} emptyText="No texts in this group" phoneOpenLabel="Edit text" phoneSkip={["Languages", "Status"]}
        mobileCard={(text) => (
          <>
            <p className="flex justify-between gap-3 text-sm font-medium">
              <span className="truncate">{nameOf(text)}</span>
              <span className="shrink-0 text-xs text-neutral-500">{statusOf(text)}</span>
            </p>
            <p className="mt-0.5 truncate text-xs text-neutral-500">{languagesOf(text)}</p>
          </>
        )}
      />

      {openText && (
        <SideDrawer title={nameOf(openText)} subtitle={noteOf(openText.note)} onClose={() => setOpenKey(null)}>
          <TextEditor key={`${openText.key}-${openText.en_version}`} text={openText} canEdit={canEdit} />
        </SideDrawer>
      )}
    </div>
  );
}
