"use client";

import { useCallback, useMemo } from "react";
import { can } from "@/config/roles";
import { useStaff } from "@/lib/api/crm";
import { personName } from "@/lib/format";
import { useSession } from "@/store/session";

/**
 * Turns a staff id into a name. Sales can't list colleagues, so they see their own name and "Staff". Every name is
 * shown with capitals ("riss" → "Riss"), here and in the staff list it returns (e.g. the Salesperson dropdown).
 */
export function useStaffNames() {
  const { user, role } = useSession();
  const { data: rawStaff } = useStaff(can(role, "LIST_STAFF"));
  const staff = useMemo(() => rawStaff?.map((member) => ({ ...member, full_name: personName(member.full_name) })), [rawStaff]);

  const nameOf = useCallback(
    (id: string | null) => {
      if (!id) return "Unassigned";
      if (id === user?.id) return personName(user.full_name);
      return staff?.find((member) => member.id === id)?.full_name ?? "Staff";
    },
    [user, staff],
  );

  return { nameOf, staff };
}
