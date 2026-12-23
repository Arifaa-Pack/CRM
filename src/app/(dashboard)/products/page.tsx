import { Suspense } from "react";
import { ProductsScreen } from "@/components/products/ProductsScreen";
import { LoadingState } from "@/components/ui";

export default function ProductsPage() {
  // ?product=<id> opens one product (from the search), so the URL is read inside Suspense
  return (
    <Suspense fallback={<LoadingState />}>
      <ProductsScreen />
    </Suspense>
  );
}
