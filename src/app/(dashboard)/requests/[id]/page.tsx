import { Suspense } from "react";
import { RequestPage } from "@/components/requests/RequestPage";
import { LoadingState } from "@/components/ui";

export default function ChangeRequestPage({ params }: PageProps<"/requests/[id]">) {
  // The id comes from the URL, so it is read inside Suspense to keep navigation instant (as on the deal page).
  return (
    <Suspense fallback={<LoadingState />}>
      {params.then(({ id }) => (
        <RequestPage id={id} />
      ))}
    </Suspense>
  );
}
