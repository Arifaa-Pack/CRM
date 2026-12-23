import { Suspense } from "react";
import { CommandPalette } from "@/components/CommandPalette";
import { GlassBackdrop } from "@/components/GlassBackdrop";
import { NavigationSpinner } from "@/components/PageSpinner";
import { Sidebar } from "@/components/Sidebar";
import { PhoneActions, TopBar } from "@/components/TopBar";
import { CrmOnly, HydrationSafeSession, SessionProvider } from "@/store/session";

/**
 * The CRM screens: glass backdrop, sidebar and top bar around every page. A content editor sees "This account
 * uses the CMS" instead (CrmOnly). Sidebar and TopBar read the URL (usePathname), so they sit inside <Suspense>:
 * with cacheComponents a URL hook outside it stops the production build (deal pages are made at runtime). Inside,
 * HydrationSafeSession keeps their first render equal to the server's HTML when they hydrate after the session has
 * loaded.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <CrmOnly>
        <GlassBackdrop />
        <div className="crm-shell flex min-h-screen flex-col gap-3 p-3 md:flex-row md:gap-4 md:p-4">
          <Suspense fallback={null}>
            <HydrationSafeSession>
              <Sidebar phoneActions={<PhoneActions />} />
            </HydrationSafeSession>
          </Suspense>
          <div className="min-w-0 flex-1">
            <Suspense fallback={null}>
              <HydrationSafeSession>
                <TopBar />
              </HydrationSafeSession>
            </Suspense>
            <main className="px-1 pb-10 md:px-4">{children}</main>
          </div>
        </div>
        <CommandPalette />
        {/* Reads the URL, so it waits inside Suspense (deal pages are made at runtime). */}
        <Suspense fallback={null}>
          <NavigationSpinner />
        </Suspense>
      </CrmOnly>
    </SessionProvider>
  );
}
