"use client";

import { useMemo, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { clusterApiUrl } from "@solana/web3.js";
import "@solana/wallet-adapter-react-ui/styles.css";
import { ToastProvider } from "@/components/toast";
import { DemoWalletAdapter } from "@/lib/demo-wallet";

/** The wallet only signs a message (Sign In With Solana): the server mints the Receipt, so users need no SOL. */
const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || clusterApiUrl("devnet");

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }),
  );
  // Wallets come from the Wallet Standard (Phantom, Solflare, Backpack, ...), plus a demo wallet to try the flow.
  const wallets = useMemo(() => (process.env.NEXT_PUBLIC_DEMO_WALLET === "0" ? [] : [new DemoWalletAdapter()]), []);
  return (
    <QueryClientProvider client={client}>
      <ConnectionProvider endpoint={RPC}>
        <WalletProvider wallets={wallets} autoConnect>
          <WalletModalProvider>
            <ToastProvider>{children}</ToastProvider>
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </QueryClientProvider>
  );
}
