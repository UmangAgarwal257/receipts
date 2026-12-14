"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { PublicKey } from "@solana/web3.js";
import type { Summary } from "./pnl";

/** A wallet's record, as one shared query: the search box, every wallet link and the wallet page use this same key,
 * so a record fetched ahead of time (while typing, on hover) shows instantly when the page opens. */
export const walletQuery = (address: string) => ({
  queryKey: ["wallet", address],
  queryFn: async (): Promise<Summary> => {
    const r = await fetch(`/api/wallet/${address}`);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
    return j as Summary;
  },
  staleTime: 5 * 60_000,
  retry: 2,
});

export const isAddress = (s: string) => {
  try {
    return new PublicKey(s.trim()).toBase58() === s.trim();
  } catch {
    return false;
  }
};

/** Start loading a wallet's record (and its page's code) before the user opens it. */
export function usePrefetchWallet() {
  const qc = useQueryClient();
  const router = useRouter();
  return useCallback(
    (address: string) => {
      if (!isAddress(address)) return;
      router.prefetch(`/w/${address}`);
      qc.prefetchQuery(walletQuery(address));
    },
    [qc, router],
  );
}

export type Resolved =
  | { kind: "wallet" }
  | { kind: "token"; name: string | null; symbol: string | null }
  | { kind: "token-account"; owner: string | null }
  | { kind: "program" };

/** What a pasted address is (wallet, token, token account, program). */
export const resolveQuery = (address: string) => ({
  queryKey: ["resolve", address],
  queryFn: async (): Promise<Resolved> => {
    const r = await fetch(`/api/resolve/${address}`);
    if (!r.ok) return { kind: "wallet" };
    return (await r.json()) as Resolved;
  },
  staleTime: 60 * 60_000,
  retry: 0,
});

export type TokenBoard = {
  token: { address: string; name: string | null; symbol: string | null; image: string | null };
  traders: { address: string; realized: number; unrealized: number; bought: number; sold: number; avgBuy: number | null; avgSell: number | null; trades: number }[];
  supported: boolean;
};

/** A token's top traders, shared by the search box (prefetch) and the token page. */
export const tokenQuery = (mint: string) => ({
  queryKey: ["token", mint],
  queryFn: async (): Promise<TokenBoard> => {
    const r = await fetch(`/api/token/${mint}`);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
    return j as TokenBoard;
  },
  staleTime: 2 * 60_000,
});
