"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { usd } from "@/lib/pnl";
import { short } from "@/lib/format";
import { summaryFromSnapshot, type Snapshot } from "@/lib/receipt";
import { isAddress, resolveQuery, tokenQuery, usePrefetchWallet, walletQuery, type Resolved } from "@/lib/queries";
import { ReceiptCard, inkOf } from "@/components/receipt-card";
import { Attribution, Button, Line, Paper, Rule, Skeleton, cn, focus } from "@/components/ui";

/** Real wallets from CoinGecko's $WIF top traders. */
const TRADER = "DcgVuxrYHCZQUtLgYSddqL12FKYa2qnWcGGyb1H79thc";
const MARKET_MAKER = "DCAKxn5PFNN1mBREPWGdk1RXg5aVH9rPErLfBFEi2Emb";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

type BoardRow = { asset: string; wallet: string; total: number; tokens: number; snapshot: Snapshot };
type Trending = { tokens: { address: string; symbol: string; change24h: number; volume24h: number }[] };

const getJson = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
  return j as T;
};

const textLink = cn("underline decoration-field-ink/50 underline-offset-4 hover:decoration-field-ink", focus);

export default function Home() {
  const board = useQuery({ queryKey: ["board"], queryFn: () => getJson<{ rows: BoardRow[] }>("/api/receipts") });
  return (
    <div className="flex flex-col gap-24">
      <section className="grid items-center gap-14 pt-6 lg:grid-cols-[1.15fr_1fr] lg:pt-12">
        <Pitch />
        <HeroReceipt board={board.data?.rows} boardSettled={!board.isLoading} />
      </section>
      <Steps />
      <section className="grid gap-12 lg:grid-cols-2" aria-label="Verified traders and trending tokens">
        <Verified rows={board.data?.rows} loading={board.isLoading} failed={board.isError} retry={() => board.refetch()} />
        <TrendingTape />
      </section>
    </div>
  );
}

function Pitch() {
  const router = useRouter();
  const qc = useQueryClient();
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const [v, setV] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const prefetch = usePrefetchWallet();
  const a = v.trim();
  const valid = isAddress(a);
  // one box for wallets and tokens: ask Solana what the address is as soon as it's pasted
  const kind = useQuery({ ...resolveQuery(a), enabled: valid });
  const k = valid ? kind.data : undefined;
  // and start loading what it will open, while the user is still deciding
  useEffect(() => {
    if (!k) return;
    if (k.kind === "wallet") prefetch(a);
    if (k.kind === "token") {
      router.prefetch(`/t/${a}`);
      qc.prefetchQuery(tokenQuery(a));
    }
  }, [k, a, prefetch, router, qc]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!a) return setErr("Paste a Solana wallet or token address.");
    if (!valid) return setErr("That isn't a Solana address. Check it's complete: they're 32 to 44 characters.");
    const r: Resolved = k ?? (await qc.fetchQuery<Resolved>(resolveQuery(a)));
    if (r.kind === "token") return router.push(`/t/${a}`);
    if (r.kind === "token-account") return r.owner ? router.push(`/w/${r.owner}`) : setErr("That's a token account. Paste the wallet that owns it.");
    if (r.kind === "program") return setErr("That's a program, not a wallet or a token.");
    router.push(`/w/${a}`);
  };

  const hint = !valid
    ? null
    : kind.isLoading
      ? "Checking the address…"
      : k?.kind === "token"
        ? `Token: ${k.name ?? "unknown name"}${k.symbol ? ` (${k.symbol})` : ""}. Opens the wallets that made the most on it.`
        : k?.kind === "token-account"
          ? "That's a token account. Opens the record of the wallet that owns it."
          : k?.kind === "program"
            ? null
            : "Wallet. Opens its trading record.";
  const label = k?.kind === "token" ? "See top traders" : "See record";

  return (
    <div>
      <h1 className="display text-[clamp(4.5rem,11vw,9.5rem)]">Show the receipts.</h1>
      <p className="mt-6 max-w-[34rem] text-xl leading-snug text-field-soft">
        Anyone can fake a PnL screenshot. Look up any Solana wallet&apos;s real record, built from CoinGecko&apos;s on-chain
        trade data, and sign once to get yours stamped and minted where anyone can check it.
      </p>
      <form onSubmit={submit} className="mt-8 max-w-[36rem]" noValidate>
        <label htmlFor="q" className="mb-2 block font-semibold">Wallet or token address</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="q"
            value={v}
            onChange={(e) => { setV(e.target.value); setErr(null); }}
            placeholder="Paste an address"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!err}
            aria-describedby="q-msg"
            className={cn("h-14 w-full min-w-0 rounded-[3px] bg-paper px-4 font-print text-lg text-ink placeholder:text-fade sm:flex-1", focus)}
          />
          <Button type="submit" size="lg" className="sm:min-w-44">{label}</Button>
        </div>
        <p id="q-msg" aria-live="polite" className={cn("mt-2 min-h-6", err || k?.kind === "program" ? "font-semibold text-field-loss" : "text-field-soft")}>
          {err ?? (k?.kind === "program" ? "That's a program, not a wallet or a token." : hint)}
        </p>
      </form>
      <p className="mt-6 max-w-[36rem] text-field-soft">
        Or open a <Link className={textLink} href={`/w/${TRADER}`} onPointerEnter={() => prefetch(TRADER)} onFocus={() => prefetch(TRADER)}>$WIF top trader</Link>, a{" "}
        <Link className={textLink} href={`/w/${MARKET_MAKER}`} onPointerEnter={() => prefetch(MARKET_MAKER)} onFocus={() => prefetch(MARKET_MAKER)}>market maker CoinGecko credits with $95B of paper gains</Link>, or the{" "}
        <Link className={textLink} href={`/t/${WIF}`}>$WIF leaderboard</Link>.{" "}
        {publicKey ? (
          <Link className={cn("font-semibold text-field-ink", textLink)} href={`/w/${publicKey.toBase58()}`}>See your own record.</Link>
        ) : (
          <button className={cn("font-semibold text-field-ink", textLink)} onClick={() => setVisible(true)}>Connect to see yours.</button>
        )}
      </p>
    </div>
  );
}

/** The one moment: a receipt prints and gets stamped. The best real verified Receipt if any, else a real trader's
 * record stamped unclaimed. */
function HeroReceipt({ board, boardSettled }: { board?: BoardRow[]; boardSettled: boolean }) {
  const top = board?.[0];
  // fetched in parallel with the board, so the hero never waits on two round trips; shared with the trader's page
  const sample = useQuery({ ...walletQuery(TRADER), enabled: !boardSettled || !top });
  const shown = top ? { s: summaryFromSnapshot(top.snapshot), href: `/r/${top.asset}`, claimed: { at: top.snapshot.at } } : sample.data ? { s: sample.data, href: `/w/${TRADER}`, claimed: null } : null;
  if (!shown)
    return (
      <div className="mx-auto w-full max-w-[22rem]" style={{ transform: "rotate(2deg)" }} aria-busy aria-label="Printing a receipt">
        <Paper className="flex h-[38rem] flex-col items-center px-6 pt-8 uppercase">
          <p className="text-2xl font-bold tracking-[0.18em]">RECEIPTS</p>
          <p className="mt-1 animate-pulse text-fade motion-reduce:animate-none">Printing…</p>
        </Paper>
      </div>
    );
  return (
    <Link href={shown.href} className={cn("block rounded-[3px] transition-transform duration-200 hover:-translate-y-1", focus)} aria-label="Open this receipt">
      <ReceiptCard s={shown.s} claimed={shown.claimed} stamp={shown.claimed ? undefined : "Unclaimed"} printing tilt={2} />
    </Link>
  );
}

/** A real sequence, so it is numbered. */
function Steps() {
  const steps = [
    { t: "Look it up", d: "Realized PnL comes straight from CoinGecko. Unrealized PnL is recounted from what the wallet really holds, so dust and phantom balances can't inflate it." },
    { t: "Sign once", d: "Your wallet signs a sign-in message. No transaction, no fee. Receipts signs the numbers too." },
    { t: "It's on Solana", d: "The receipt is minted to your wallet with every number and both signatures stored on chain. Anyone can check it." },
  ];
  return (
    <section aria-label="How a receipt is made">
      <ol className="grid gap-10 border-t border-field-line pt-10 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.t} className="flex gap-5">
            <span className="display text-6xl text-field-soft" aria-hidden>{i + 1}</span>
            <div>
              <h2 className="text-xl font-semibold">{s.t}</h2>
              <p className="mt-2 leading-relaxed text-field-soft">{s.d}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Tape({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="display text-5xl">{title}</h2>
      <p className="mt-2 mb-5 text-field-soft">{sub}</p>
      <Paper className="px-6 pt-7 pb-9 text-[15px] leading-loose">{children}</Paper>
    </div>
  );
}

function Verified({ rows, loading, failed, retry }: { rows?: BoardRow[]; loading: boolean; failed: boolean; retry: () => void }) {
  const prefetch = usePrefetchWallet();
  return (
    <Tape title="Verified traders" sub="Every receipt claimed so far, read from Solana, best first.">
      {loading ? (
        <Skeleton paper className="h-40" />
      ) : failed ? (
        <p>THE SOLANA RPC DID NOT ANSWER. <button className={cn("underline", focus)} onClick={retry}>Try again</button></p>
      ) : !rows?.length ? (
        <p className="uppercase">No receipts claimed yet.<br /><span className="normal-case text-fade">Yours could be the first line on this tape.</span></p>
      ) : (
        <>
          {rows.slice(0, 12).map((r, i) => (
            <Line key={r.asset} href={`/r/${r.asset}`} onIntent={() => prefetch(r.wallet)} label={<>{String(i + 1).padStart(2, "0")} <span className="normal-case">{short(r.wallet, 5)}</span></>} value={usd(r.total, true)} valueClass={inkOf(r.total)} />
          ))}
          <Rule />
          <Line label={`${rows.length} verified`} value="" />
        </>
      )}
    </Tape>
  );
}

function TrendingTape() {
  const q = useQuery({ queryKey: ["trending"], queryFn: () => getJson<Trending>("/api/trending") });
  return (
    <Tape title="Trending now" sub="Pick a token to see the 50 wallets that made the most on it.">
      {q.isLoading ? (
        <Skeleton paper className="h-40" />
      ) : q.isError || !q.data ? (
        <p>COINGECKO DID NOT ANSWER. <button className={cn("underline", focus)} onClick={() => q.refetch()}>Try again</button></p>
      ) : (
        <>
          {q.data.tokens.map((t) => (
            <Line
              key={t.address}
              href={`/t/${t.address}`}
              label={<>{t.symbol.toUpperCase()} <span className="text-fade">vol {usd(t.volume24h)}</span></>}
              value={`${t.change24h >= 0 ? "+" : ""}${Math.round(t.change24h)}%`}
              valueClass={inkOf(t.change24h)}
            />
          ))}
          <Rule />
          <Attribution onPaper className="text-[13px]" />
        </>
      )}
    </Tape>
  );
}
