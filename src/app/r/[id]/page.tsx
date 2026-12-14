import { Suspense } from "react";
import { io } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { usd } from "@/lib/pnl";
import { short } from "@/lib/format";
import { summaryFromSnapshot, verifyToken } from "@/lib/receipt";
import { attestPublicKey } from "@/server/keys";
import { explorer, receiptFromAsset } from "@/server/chain";
import { ReceiptCard } from "@/components/receipt-card";
import { Attribution, Notice, Skeleton, cn, focus } from "@/components/ui";
import { LiveCheck, MintButton, ShareButtons } from "./client";

type Params = { params: Promise<{ id: string }> };

/** An id is a Receipt NFT's address, or (signed but not minted) the Receipt token itself. */
async function load(id: string) {
  const isToken = id.includes(".");
  const fromChain = isToken ? null : await receiptFromAsset(id);
  const token = isToken ? decodeURIComponent(id) : fromChain?.token;
  if (!token) return null;
  const v = verifyToken(token, attestPublicKey());
  return v ? { ...v, token, asset: isToken ? null : id, owner: fromChain?.owner ?? null } : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  // a Receipt is read live from Solana and verified with crypto: always at request time, never prerendered
  await io();
  const { id } = await params;
  const r = await load(id);
  if (!r) return { title: "Receipt not found · Receipts" };
  const s = r.snapshot;
  const title = `${usd(s.t, true)} on Solana · verified Receipt`;
  const description = `Wallet ${short(s.w)}: ${usd(s.r, true)} realized over ${s.k} tokens. Signed by the wallet, data by CoinGecko API.`;
  const image = r.asset ? `/api/og/${r.asset}` : `/api/og/${encodeURIComponent(r.token)}`;
  return { title, description, openGraph: { title, description, images: [image] }, twitter: { card: "summary_large_image", title, description, images: [image] } };
}

export default function ReceiptPage({ params }: Params) {
  return (
    <Suspense fallback={<div className="grid gap-14 pt-6 lg:grid-cols-[22rem_1fr]"><Skeleton paper className="h-[40rem] -rotate-1" /><Skeleton className="h-64" /></div>}>
      <ReceiptView params={params} />
    </Suspense>
  );
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={cn("mt-0.5 font-print text-lg font-bold", ok ? "text-field-ink" : "text-field-loss")} aria-label={ok ? "Valid" : "Invalid"}>{ok ? "[x]" : "[ ]"}</span>
      <span className="leading-relaxed">{children}</span>
    </li>
  );
}

const link = cn("underline decoration-field-ink/50 underline-offset-4 hover:decoration-field-ink", focus);

async function ReceiptView({ params }: Params) {
  await io();
  const { id } = await params;
  const r = await load(id);
  if (!r)
    return (
      <div className="pt-10">
        <Notice
          title="There's no receipt at this link"
          body="It isn't a Receipts link, or the NFT isn't in the Receipts collection. Check the link, or look the wallet up yourself."
          action={<Link href="/" className={link}>Look up a wallet</Link>}
        />
      </div>
    );
  const s = r.snapshot;
  const valid = r.server && r.wallet;
  return (
    <div className="grid gap-14 pt-6 lg:grid-cols-[22rem_1fr]">
      <div className="lg:sticky lg:top-8 lg:self-start">
        <ReceiptCard s={summaryFromSnapshot(s)} claimed={valid ? { at: s.at } : null} stamp={valid ? undefined : "Void"} />
      </div>
      <div className="flex min-w-0 flex-col gap-12">
        <header>
          <p className="text-lg text-field-soft">
            {valid ? "Verified." : "This receipt does not check out."} Wallet{" "}
            <Link className={cn("font-print text-field-ink", link)} href={`/w/${s.w}`}>{short(s.w, 6)}</Link> claimed{" "}
            {new Date(s.at).toUTCString().slice(5, 22)} UTC
          </p>
          <p className={cn("display mt-2 text-[clamp(4rem,9vw,7.5rem)]", s.t < 0 && "text-field-loss")}>{usd(s.t, true)}</p>
          <p className="mt-3 text-lg text-field-soft">{usd(s.r, true)} realized over {s.k.toLocaleString()} tokens on Solana.</p>
        </header>
        <section aria-labelledby="checks-h">
          <h2 id="checks-h" className="text-2xl font-semibold">How you know it&apos;s real</h2>
          <ul className="mt-4 flex max-w-2xl flex-col gap-3">
            <Check ok={r.wallet}>The wallet itself signed in to claim it (nonce <span className="font-print">{s.n.slice(0, 13)}</span>).</Check>
            <Check ok={r.server}>Receipts signed these exact numbers, as CoinGecko reported them (key <span className="font-print">{short(attestPublicKey())}</span>).</Check>
            {r.asset ? (
              <Check ok>
                Both signatures are stored on Solana in{" "}
                <a className={cn("font-print", link)} href={explorer("address", r.asset)} target="_blank" rel="noreferrer">this NFT</a>
                {r.owner && r.owner !== s.w ? `, now held by ${short(r.owner)}` : ", held by the same wallet"}.
              </Check>
            ) : (
              <li className="text-field-soft">Not minted on Solana yet.</li>
            )}
          </ul>
          {!r.asset && valid && <MintButton token={r.token} />}
        </section>
        <LiveCheck wallet={s.w} then={s.t} />
        {valid && <ShareButtons total={s.t} url={r.asset ? `/r/${r.asset}` : `/r/${encodeURIComponent(r.token)}`} explorerHref={r.asset ? explorer("address", r.asset) : undefined} />}
        <Attribution />
      </div>
    </div>
  );
}
