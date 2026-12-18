"use client";

import { Check } from "lucide-react";
import { can } from "@/config/roles";
import { markTaskDone } from "@/lib/api/tasks";
import { useSession } from "@/store/session";
import { DeleteRecord } from "@/components/DeleteRecord";
import { Button } from "@/components/ui";

/** CRM-04 / 4 Dec §1.4: close a task the person dealt with; the manager or the MD can also delete it (soft, MFA). */
export function TaskActions({ taskId }: { taskId: string }) {
  const { role } = useSession();
  return (
    // Usability review (18 Dec): Mark done and Delete task are the same button, side by side; an open delete form takes the row.
    <div className="flex flex-wrap items-start gap-2">
      <Button variant="secondary" onClick={() => void markTaskDone(taskId)}>
        <Check className="size-4" /> Mark done
      </Button>
      {can(role, "DELETE_RECORDS") && (
        <div className="min-w-0 has-[form]:basis-full">
          <DeleteRecord kind="task" id={taskId} label="Task" />
        </div>
      )}
    </div>
  );
}
