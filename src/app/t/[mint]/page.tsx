import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { TokenView } from "./token-view";

export default function TokenPage() {
  return (
    <Suspense fallback={<Skeleton paper className="mt-6 h-[40rem] max-w-3xl" />}>
      <TokenView />
    </Suspense>
  );
}
