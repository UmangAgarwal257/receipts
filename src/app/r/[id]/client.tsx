"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { usd } from "@/lib/pnl";
import { walletQuery } from "@/lib/queries";
import { useToast } from "@/components/toast";
import { Button, Skeleton, buttonClass, cn } from "@/components/ui";

/** The record now, read fresh from CoinGecko, next to the signed one. */
export function LiveCheck({ wallet, then }: { wallet: string; then: number }) {
  const q = useQuery(walletQuery(wallet));
  const diff = q.data ? q.data.total - then : 0;
  return (
    <section aria-labelledby="live-h">
      <h2 id="live-h" className="text-2xl font-semibold">Since it was signed</h2>
      {q.isLoading ? (
        <Skeleton className="mt-4 h-16 max-w-md" />
      ) : q.isError || !q.data ? (
        <p className="mt-2 text-field-soft">CoinGecko isn&apos;t answering right now. The signed receipt is unaffected.</p>
      ) : (
        <dl className="mt-4 grid max-w-xl grid-cols-3 gap-6">
          {[
            ["Signed", usd(then, true), false],
            ["Today", usd(q.data.total, true), q.data.total < 0],
            ["Change", usd(diff, true), diff < 0],
          ].map(([k, v, neg]) => (
            <div key={k as string}>
              <dt className="text-field-soft">{k}</dt>
              <dd className={cn("display mt-1 text-4xl", neg && "text-field-loss")}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function ShareButtons({ total, url, explorerHref }: { total: number; url: string; explorerHref?: string }) {
  const [copied, setCopied] = useState(false);
  const abs = typeof window === "undefined" ? url : new URL(url, window.location.origin).toString();
  const text = `My Solana trading record: ${usd(total, true)}. Signed by my wallet and minted on Solana, so you don't have to trust a screenshot.\n\nData by @coingecko_api, built for @superteam`;
  return (
    <div className="flex flex-wrap gap-3">
      <a className={buttonClass("paper", "lg")} href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(abs)}`} target="_blank" rel="noreferrer">
        Post on X
      </a>
      <Button
        variant="line"
        size="lg"
        onClick={async () => {
          await navigator.clipboard.writeText(abs);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </Button>
      {explorerHref && (
        <a className={buttonClass("line", "lg")} href={explorerHref} target="_blank" rel="noreferrer">
          View on explorer
        </a>
      )}
    </div>
  );
}

export function MintButton({ token }: { token: string }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      className="mt-5"
      variant="stamp"
      size="lg"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const id = toast.push({ kind: "pending", title: "Minting your receipt…" });
        try {
          const r = await fetch("/api/mint", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error);
          toast.update(id, { kind: "success", title: "Minted to your wallet", href: j.explorer });
          router.push(`/r/${j.asset}`);
        } catch (e) {
          toast.update(id, { kind: "error", title: "The mint didn't go through", body: (e as Error).message });
        } finally {
          setBusy(false);
        }
      }}
    >
      Mint it on Solana
    </Button>
  );
}
