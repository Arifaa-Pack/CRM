"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { ROLE_LABEL } from "@/config/roles";
import { personName } from "@/lib/format";
import { useSession } from "@/store/session";
import { initialsOf } from "@/components/ui";

/**
 * The signed-in person, with Log out: at the bottom of the laptop / tablet sidebar, and on a phone at the bottom of the
 * slide-in menu (team review, 22 Dec: not in the phone top bar). The name opens My account, the icon logs out.
 */
export function ProfileMenu({ inMenu = false, onNavigate }: { inMenu?: boolean; onNavigate?: () => void }) {
  const { user, role, logOut } = useSession();
  const name = personName(user?.full_name ?? "");

  return (
    <div className={`${inMenu ? "flex" : "hidden md:flex"} shrink-0 items-center gap-2 border-t border-dashed border-neutral-200 pt-4`}>
      <Link href="/account" onClick={onNavigate} className="press flex min-w-0 flex-1 items-center gap-2 rounded-full p-1 hover-white">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-black text-xs font-semibold text-white">{initialsOf(name) || "A"}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name || " "}</span>
          <span className="block text-xs text-neutral-500">{user ? ROLE_LABEL[role] : " "}</span>
        </span>
      </Link>
      <button onClick={() => void logOut()} aria-label="Log out" title="Log out" className="press grid size-9 shrink-0 place-items-center rounded-full text-neutral-500 hover-white hover:text-black">
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
