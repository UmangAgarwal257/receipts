"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import bs58 from "bs58";
import { usd, type Summary } from "@/lib/pnl";
import { short } from "@/lib/format";
import { useToast } from "@/components/toast";
import { isUserRejection } from "@/lib/wallet-errors";
import { Button, cn, focus } from "@/components/ui";

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
  return j as T;
}

/** Sign one message, get a signed Receipt, have it minted to the wallet (Receipts pays: no SOL needed). */
export function useClaim() {
  const { publicKey, signMessage } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const claim = async () => {
    if (!publicKey) return;
    if (!signMessage) {
      toast.push({ kind: "error", title: "This wallet cannot sign messages", body: "Use Phantom, Solflare or Backpack." });
      return;
    }
    setBusy(true);
    const wallet = publicKey.toBase58();
    const id = toast.push({ kind: "pending", title: "Sign in with your wallet…", body: "This only signs a message: no transaction, no fee." });
    try {
      const r = await fetch(`/api/claim?wallet=${wallet}`);
      const ch = (await r.json()) as { nonce: string; at: string; message: string; error?: string };
      if (!r.ok) throw new Error(ch.error);
      const sig = await signMessage(new TextEncoder().encode(ch.message));
      toast.update(id, { title: "Signing your record…", body: "Reading it fresh from CoinGecko." });
      const { token } = await post<{ token: string }>("/api/claim", { wallet, nonce: ch.nonce, at: ch.at, signature: bs58.encode(sig) });
      toast.update(id, { title: "Minting your Receipt on Solana…", body: "Receipts pays the fee." });
      try {
        const m = await post<{ asset: string; explorer: string }>("/api/mint", { token });
        toast.update(id, { kind: "success", title: "Stamped and minted to your wallet", body: undefined, href: m.explorer });
        router.push(`/r/${m.asset}`);
      } catch (e) {
        // the signed Receipt is valid on its own: show it, offer the mint again from its page
        toast.update(id, { kind: "error", title: "Signed, but the mint failed", body: `${(e as Error).message} Your Receipt is still valid.` });
        router.push(`/r/${token}`);
      }
    } catch (e) {
      if (isUserRejection(e)) toast.update(id, { kind: "info", title: "Cancelled. Nothing was signed.", body: undefined });
      else toast.update(id, { kind: "error", title: "Couldn't claim this receipt", body: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return { claim, busy };
}

export function ClaimPanel({ s }: { s: Summary }) {
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const { claim, busy } = useClaim();
  const mine = publicKey?.toBase58() === s.wallet;

  return (
    <section aria-labelledby="claim-h" className="border-l-4 border-field-ink py-1 pl-5">
      <h2 id="claim-h" className="text-2xl font-semibold">{mine ? "This is your record. Get it stamped." : "Is this your wallet?"}</h2>
      <p className="mt-2 max-w-xl leading-relaxed text-field-soft">
        Sign one message: no transaction, no fee. Receipts signs these numbers as CoinGecko reports them today and mints
        the receipt to your wallet, so your {usd(s.total, true)} can be checked by anyone instead of taken on trust.
      </p>
      <div className="mt-5">
        {!publicKey ? (
          <Button variant="stamp" size="lg" onClick={() => setVisible(true)}>Connect wallet to claim</Button>
        ) : mine ? (
          <Button variant="stamp" size="lg" onClick={claim} loading={busy}>Sign and mint my receipt</Button>
        ) : (
          <p>
            You&apos;re connected as <span className="font-print">{short(publicKey.toBase58())}</span>.{" "}
            <Link href={`/w/${publicKey.toBase58()}`} className={cn("font-semibold underline underline-offset-4", focus)}>Open your own record</Link> to claim it.
          </p>
        )}
      </div>
    </section>
  );
}
