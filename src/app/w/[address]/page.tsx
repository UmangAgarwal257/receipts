import { Suspense } from "react";
import { WalletSkeleton, WalletView } from "./wallet-view";

export default function WalletPage() {
  return (
    <Suspense fallback={<WalletSkeleton />}>
      <WalletView />
    </Suspense>
  );
}
