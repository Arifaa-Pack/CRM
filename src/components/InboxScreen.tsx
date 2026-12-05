"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useInbox } from "@/lib/api/crm";
import { humanize } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { TASK_LABEL, isClosableTask } from "@/lib/api/tasks";
import { EmptyRow, InboxRow } from "@/components/lists";
import { TaskActions } from "@/components/TaskActions";
import { ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";

const ALL = "all";

/** §20.2 My inbox: everything waiting for this person, overdue first, then by due time. */
export function InboxScreen() {
  const { data: inbox, error } = useInbox();
  const now = useNow();
  const [selectedKind, setKind] = useState(ALL);

  if (error && !inbox) return <ErrorState message={error.message} />;
  if (!inbox || now === null) return <LoadingState />;

  const kinds = [...new Set(inbox.map((item) => item.kind))];
  const kind = kinds.includes(selectedKind) ? selectedKind : ALL;
  // Each tab says how many items it holds: "All (4)", "Approvals (2)".
  const countOf = (id: string) => inbox.filter((item) => item.kind === id).length;
  const plural = (text: string) => (text.endsWith("s") ? text : `${text}s`);
  const tabs = [{ id: ALL, label: `All (${inbox.length})` }, ...kinds.map((id) => ({ id, label: `${TASK_LABEL[id] ?? plural(humanize(id))} (${countOf(id)})` }))];
  const items = inbox
    .filter((item) => kind === ALL || item.kind === kind)
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.due_at ?? "~").localeCompare(b.due_at ?? "~"));
  const overdueCount = inbox.filter((item) => item.overdue).length;

  return (
    <>
      <PageHeader title="Inbox" subtitle={overdueCount > 0 ? `${inbox.length} waiting · ${overdueCount} overdue` : `${inbox.length} waiting`}>
        {kinds.length > 1 && <SegmentedControl options={tabs} value={kind} onChange={setKind} label="Type" />}
      </PageHeader>
      <section className="animate-enter panel p-4">
        {/* A new list per tab: switching shows it at once; only an item finished in place fades out. */}
        <ul key={kind} className="space-y-2">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <InboxRow key={`${item.kind}-${item.ref_id}`} item={item} now={now} showKind={kind === ALL} footer={isClosableTask(item.kind) ? <TaskActions taskId={item.ref_id} /> : undefined} />
            ))}
          </AnimatePresence>
        </ul>
        {items.length === 0 && <EmptyRow text="Nothing waiting" />}
      </section>
    </>
  );
}
