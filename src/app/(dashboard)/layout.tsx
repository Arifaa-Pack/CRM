import { CommandPalette } from "@/components/CommandPalette";
import { FindHighlighter } from "@/components/search/FindHighlighter";
import { GlassBackdrop } from "@/components/GlassBackdrop";
import { NavigationSpinner } from "@/components/PageSpinner";
import { Sidebar } from "@/components/Sidebar";
import { PhoneActions, TopBar } from "@/components/TopBar";
import { Suspense } from "react";
import { SessionProvider } from "@/store/session";

/** The CRM screens: glass backdrop, sidebar and top bar around every page. */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <GlassBackdrop />
      <div className="crm-shell flex min-h-screen flex-col gap-3 p-3 md:flex-row md:gap-4 md:p-4">
        <Sidebar phoneActions={<PhoneActions />} />
        <div className="min-w-0 flex-1">
          <TopBar />
          <main className="px-1 pb-10 md:px-4">{children}</main>
        </div>
      </div>
      <CommandPalette />
      {/* Reads the URL, so it waits inside Suspense (deal pages are made at runtime). */}
      <Suspense fallback={null}>
        <NavigationSpinner />
        <FindHighlighter />
      </Suspense>
    </SessionProvider>
  );
}
