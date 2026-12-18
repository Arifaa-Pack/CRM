"use client";

import { useStaffNames } from "@/hooks/useStaffNames";
import { Select } from "@/components/forms";

/**
 * Team review (18 Dec): the manager and the MD pick whose numbers to see ("" is their own, or everyone's on the
 * Overview). Only shown to roles that may see the team board.
 */
export function SalespersonPicker({ value, onChange, emptyLabel }: { value: string; onChange: (userId: string) => void; emptyLabel: string }) {
  const { staff } = useStaffNames();
  const salespeople = (staff ?? []).filter((member) => member.role === "sales");
  return (
    <Select
      label="Numbers for"
      className="min-w-44 sm:w-52"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={[{ value: "", label: emptyLabel }, ...salespeople.map((member) => ({ value: member.id, label: member.full_name }))]}
    />
  );
}
