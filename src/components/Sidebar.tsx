"use client";

import { BarChart3, Boxes, FilePen, Inbox, LayoutDashboard, Package, Settings, SquareKanban, Truck, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Permission, can } from "@/config/roles";
import { useDismiss } from "@/hooks/useDismiss";
import { useSession } from "@/store/session";
import { BrandMark } from "@/components/BrandMark";
import { ProfileMenu } from "@/components/ProfileMenu";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { useTypedNumbers } from "@/hooks/useTypedNumbers";

export const NAV_ITEMS: { href: string; label: string; icon: typeof Inbox; matches: string[]; permission?: Permission }[] = [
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

function NavLinks({ activePath, onNavigate }: { activePath: string | null; onNavigate?: () => void }) {
  const { role } = useSession();
  // The page's item stays in view when the sidebar has scrolled (usability review, 18 Dec).
  useEffect(() => {
    document.querySelector('aside nav [aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activePath]);
  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.filter((item) => !item.permission || can(role, item.permission)).map((item) => {
        const isActive = activePath === item.href || (activePath !== null && item.matches.some((path) => activePath.startsWith(path)));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            // No grow on hover: inside the scrolling sidebar it was clipped and jumped; only the colours fade.
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 md:py-2 ${isActive ? "bg-black text-white shadow-md" : "text-neutral-500 hover:bg-neutral-200 hover:text-black"}`}
          >
            <item.icon className="size-4 shrink-0" strokeWidth={1.75} />
            <span className="whitespace-nowrap">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return <NavLinks activePath={usePathname()} onNavigate={onNavigate} />;
}

/**
 * Phone (team review, 22 Dec): the page's name beside the logo in the top bar ("Arifaa" on the Overview, whose own
 * title is the greeting). Null on other screens (a deal, the account), which keep their own title on the page.
 */
export function phoneTitleFor(pathname: string): string | null {
  if (pathname === "/") return "Arifaa";
  return NAV_ITEMS.find((item) => item.href === pathname)?.label ?? null;
}

/**
 * The page's name beside the logo. A long name (Personal Information) is a step smaller and may take two lines, never cut
 * off. data-page-named tells the CSS (globals.css) to hide the same title on the page below.
 */
function PhoneTitle({ title, isPageNamed = false }: { title: string; isPageNamed?: boolean }) {
  return (
    <span data-page-named={isPageNamed || undefined} className={`line-clamp-2 min-w-0 leading-tight font-semibold tracking-tight ${title.length > 12 ? "text-base" : "text-lg"}`}>
      {title}
    </span>
  );
}

function PagePhoneTitle() {
  const pathname = usePathname();
  const title = phoneTitleFor(pathname);
  return <PhoneTitle title={title ?? "Arifaa"} isPageNamed={pathname !== "/" && title !== null} />;
}

/**
 * Phone (usability review, 18 Dec): the row of small icons at the top was hard to use, so the top bar shows only the
 * logo and the person; a tap on the logo slides the full menu in from the left, with every page's name. A tap on a
 * page, outside the menu or Escape closes it.
 */
function PhoneMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setIsOpen(false), []);
  useDismiss(panelRef, isOpen, close);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
      {/* The logo mark only, on the far left (team review, 22 Dec: no "Arifaa" word, no ☰): a tap opens the menu. */}
      <button type="button" onClick={() => setIsOpen(true)} aria-label="Open the menu" aria-expanded={isOpen} className="press flex items-center rounded-full p-1">
        <BrandMark size={32} />
      </button>
      {/* The address is read inside Suspense (a production build needs it); until then the bar says Arifaa. */}
      <Suspense fallback={<PhoneTitle title="Arifaa" />}>
        <PagePhoneTitle />
      </Suspense>
      {/* Drawn on the page body: inside the glass top bar (backdrop-filter) a fixed menu would be trapped in the bar. */}
      {isOpen &&
        createPortal(
        <div className="fixed inset-0 z-[60] bg-black/25 backdrop-blur-[2px]">
          <div ref={panelRef} role="dialog" aria-label="Menu" className="animate-enter scroll-thin flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto rounded-r-[2rem] bg-white p-4 pt-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-neutral-200 px-2 pb-4">
              <span className="flex items-center gap-2.5">
                <BrandMark size={36} />
                <span className="text-xl leading-none font-bold tracking-tight">Arifaa</span>
              </span>
              <button type="button" onClick={close} aria-label="Close the menu" className="press grid size-9 place-items-center rounded-full hover:bg-neutral-100">
                <X className="size-4" />
              </button>
            </div>
            <Suspense fallback={<NavLinks activePath={null} onNavigate={close} />}>
              <ActiveNavLinks onNavigate={close} />
            </Suspense>
            {/* The person, with Log out, at the bottom of the menu (team review, 22 Dec). */}
            <div className="mt-auto pt-6">
              <ProfileMenu inMenu onNavigate={close} />
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}

/** `phoneActions`: the global search and the bell, in the phone top bar beside the menu (team review, 22 Dec). */
export function Sidebar({ phoneActions }: { phoneActions?: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  useSmoothScroll(scroller);
  // The sidebar is on every CRM screen, so number boxes everywhere are typed only.
  useTypedNumbers();
  return (
    <aside className="panel relative z-50 flex items-center justify-between gap-3 px-3 py-2.5 md:sticky md:top-4 md:h-[calc(100vh-2rem)] md:w-60 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:p-4 md:pt-6">
      <PhoneMenu />
      <div className="flex items-center gap-2 md:hidden">{phoneActions}</div>
      <Link href="/" className="group hidden shrink-0 items-end gap-3 border-b border-neutral-200 px-3 pb-5 md:flex">
        <BrandMark size={40} className="transition-transform duration-500 group-hover:-rotate-6" />
        <span className="text-xl leading-none font-bold tracking-tight">Arifaa</span>
      </Link>
      {/* Laptop / tablet: on short screens the links scroll here, so the person card (with Log out) stays in view. */}
      <div ref={scroller} className="sidebar-scroll hidden min-h-0 flex-1 md:-mx-1 md:mt-6 md:block md:overflow-y-auto md:px-1 md:py-3">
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
