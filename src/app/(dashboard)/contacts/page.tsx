import { Suspense } from "react";
import { ContactsScreen } from "@/components/records/ContactsScreen";
import { LoadingState } from "@/components/ui";

export default function ContactsPage() {
  // ?contact=<id> opens one contact (a deal's "Probably ..." line links here), so the URL is read inside Suspense
  return (
    <Suspense fallback={<LoadingState />}>
      <ContactsScreen />
    </Suspense>
  );
}
