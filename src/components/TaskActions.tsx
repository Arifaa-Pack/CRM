"use client";

import { Check } from "lucide-react";
import { can } from "@/config/roles";
import { markTaskDone } from "@/lib/api/tasks";
import { useSession } from "@/store/session";
import { DeleteRecord } from "@/components/DeleteRecord";

/** CRM-04 / 4 Dec §1.4: close a task the person dealt with; the manager or the MD can also delete it (soft, MFA). */
export function TaskActions({ taskId }: { taskId: string }) {
  const { role } = useSession();
  return (
    <div className="flex flex-wrap items-start gap-1">
      <button type="button" onClick={() => void markTaskDone(taskId)} className="press inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium hover:border-black">
        <Check className="size-3.5" /> Mark done
      </button>
      {can(role, "DELETE_RECORDS") && (
        <div className="min-w-0 flex-1">
          <DeleteRecord kind="task" id={taskId} label="Task" />
        </div>
      )}
    </div>
  );
}
