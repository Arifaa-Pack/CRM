"use client";

import { LogOut, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { ROLE_LABEL } from "@/config/roles";
import { useDismiss } from "@/hooks/useDismiss";
import { personName } from "@/lib/format";
import { useSession } from "@/store/session";
import { Avatar, initialsOf } from "@/components/ui";
import { POPOVER_SPRING } from "@/config/motion";

/** The signed-in person, with Log out. */
export function ProfileMenu() {
  const { user, role, logOut } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, isOpen, useCallback(() => setIsOpen(false), []));
  const name = personName(user?.full_name ?? "");

  return (
    <>
    {/* Laptop: the CMS person row, a dashed line above it; the name opens My account, the icon logs out. */}
    <div className="hidden shrink-0 items-center gap-2 border-t border-dashed border-neutral-200 pt-4 md:flex">
      <Link href="/account" className="press flex min-w-0 flex-1 items-center gap-2 rounded-full p-1 hover-white">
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
    <div ref={containerRef} className="relative md:hidden">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={POPOVER_SPRING}
            className="absolute top-full right-0 z-40 mt-2 w-60 rounded-3xl bg-white p-2 shadow-2xl ring-1 ring-black/5"
          >
            {user && <p className="truncate px-3 pt-1.5 pb-2 text-xs text-neutral-500">{user.email}</p>}
            <Link role="menuitem" href="/account" onClick={() => setIsOpen(false)} className="press flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-sm hover-white">
              <UserRound className="size-4" /> My account
            </Link>
            <button
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                void logOut();
              }}
              className="press flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-sm hover-white"
            >
              <LogOut className="size-4" /> Log out
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={`press relative z-40 flex w-full items-center rounded-full p-1 hover-white ${isOpen ? "bg-neutral-100" : ""}`}
      >
        <Avatar name={name} size="md" inverted />
      </button>
    </div>
    </>
  );
}
