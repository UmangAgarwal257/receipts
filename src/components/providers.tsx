"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { WalletError } from "@solana/wallet-adapter-base";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { clusterApiUrl } from "@solana/web3.js";
import "@solana/wallet-adapter-react-ui/styles.css";
import { ToastProvider } from "@/components/toast";
import { DemoWalletAdapter } from "@/lib/demo-wallet";
import { isUserRejection } from "@/lib/wallet-errors";

/** The wallet only signs a message (Sign In With Solana): the server mints the Receipt, so users need no SOL. */
const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || clusterApiUrl("devnet");

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }),
  );
  // Wallets come from the Wallet Standard (Phantom, Solflare, Backpack, ...), plus a demo wallet to try the flow.
  const wallets = useMemo(() => (process.env.NEXT_PUBLIC_DEMO_WALLET === "0" ? [] : [new DemoWalletAdapter()]), []);
  // The adapter reports every wallet error here, and by default logs it as an error. Closing the wallet's popup or
  // cancelling a signature is the user's choice, not a failure: the flow that asked handles it, so stay quiet.
  const onError = useCallback((e: WalletError) => {
    if (isUserRejection(e)) return;
    console.warn(`[wallet] ${e.name}: ${e.message}`);
  }, []);
  return (
    <QueryClientProvider client={client}>
      <ConnectionProvider endpoint={RPC}>
        <WalletProvider wallets={wallets} autoConnect onError={onError}>
          <WalletModalProvider>
            <ToastProvider>{children}</ToastProvider>
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </QueryClientProvider>
  );
}

