"use client";

import { BarChart3, Boxes, FilePen, Inbox, LayoutDashboard, Package, Settings, SquareKanban, Truck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { type Permission, can } from "@/config/roles";
import { useSession } from "@/store/session";
import { BrandMark } from "@/components/BrandMark";
import { ProfileMenu } from "@/components/ProfileMenu";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";

const NAV_ITEMS: { href: string; label: string; icon: typeof Inbox; matches: string[]; permission?: Permission }[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard, matches: [] },
  { href: "/inbox", label: "Inbox", icon: Inbox, matches: ["/inbox"] },
  { href: "/pipeline", label: "Leads", icon: SquareKanban, matches: ["/pipeline", "/deals"] },
  { href: "/requests", label: "Requests", icon: FilePen, matches: ["/requests"] },
  { href: "/contacts", label: "Contacts", icon: Users, matches: ["/contacts"] },
  { href: "/orders", label: "Orders", icon: Truck, matches: ["/orders"] },
  { href: "/products", label: "Catalog", icon: Package, matches: ["/products"] },
  { href: "/stock", label: "Inventory", icon: Boxes, matches: ["/stock"] },
  { href: "/dashboards", label: "Personal Information", icon: BarChart3, matches: ["/dashboards"] },
  { href: "/settings", label: "Settings", icon: Settings, matches: ["/settings"], permission: "OPEN_SETTINGS" },
];

function NavLinks({ activePath }: { activePath: string | null }) {
  const { role } = useSession();
  // The page's item stays in view when the sidebar has scrolled (usability review, 18 Dec).
  useEffect(() => {
    document.querySelector('aside nav [aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activePath]);
  return (
    <nav className="scroll-thin flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {NAV_ITEMS.filter((item) => !item.permission || can(role, item.permission)).map((item) => {
        const isActive = activePath === item.href || (activePath !== null && item.matches.some((path) => activePath.startsWith(path)));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            aria-current={isActive ? "page" : undefined}
            // No grow on hover: inside the scrolling sidebar it was clipped and jumped; only the colours fade.
            className={`flex shrink-0 items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 md:rounded-xl md:py-2 ${isActive ? "bg-black text-white shadow-md" : "text-neutral-500 hover:bg-neutral-200 hover:text-black"}`}
          >
            <item.icon className="size-4" strokeWidth={1.75} />
            <span className="hidden md:inline">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNavLinks() {
  return <NavLinks activePath={usePathname()} />;
}

export function Sidebar() {
  const scroller = useRef<HTMLDivElement>(null);
  useSmoothScroll(scroller);
  return (
    <aside className="panel relative z-50 flex items-center justify-between gap-3 px-3 py-2.5 md:sticky md:top-4 md:h-[calc(100vh-2rem)] md:w-56 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:p-4 md:pt-6">
      <Link href="/" className="group flex shrink-0 items-center gap-3 md:items-end md:border-b md:border-neutral-200 md:px-3 md:pb-5">
        <BrandMark size={40} className="transition-transform duration-500 group-hover:-rotate-6" />
        <span className="hidden text-xl leading-none font-semibold tracking-tight md:inline">Arifaa</span>
      </Link>
      {/* On short screens the links scroll here, so the person card (with Log out) stays in view. */}
      <div ref={scroller} className="sidebar-scroll min-w-0 flex-1 md:-mx-1 md:mt-6 md:min-h-0 md:overflow-y-auto md:px-1 md:py-3">
        {/* One steady box for the smooth scroll to move. Deal pages are created at runtime, so reading the URL waits inside Suspense. */}
        <div>
          <Suspense fallback={<NavLinks activePath={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </div>
      </div>
      <ProfileMenu />
    </aside>
  );
}
