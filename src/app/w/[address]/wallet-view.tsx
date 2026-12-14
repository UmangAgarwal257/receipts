"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { usd, type Summary } from "@/lib/pnl";
import { walletQuery } from "@/lib/queries";
import { price, short } from "@/lib/format";
import { ReceiptCard, inkOf } from "@/components/receipt-card";
import { ClaimPanel } from "@/components/claim";
import { Attribution, ErrorNotice, Notice, Paper, Rule, Skeleton, cn, focus } from "@/components/ui";

export function WalletSkeleton() {
  return (
    <div className="grid gap-14 pt-6 lg:grid-cols-[22rem_1fr]" aria-busy aria-label="Printing this wallet's receipt">
      <div className="mx-auto w-full max-w-[22rem]" style={{ transform: "rotate(-1.2deg)" }}>
        <Paper className="flex h-[40rem] flex-col items-center px-6 pt-8 uppercase">
          <p className="text-2xl font-bold tracking-[0.18em]">RECEIPTS</p>
          <p className="mt-1 animate-pulse text-fade motion-reduce:animate-none">Printing…</p>
        </Paper>
      </div>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-24 w-3/4" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="mt-6 h-14 w-64" />
      </div>
    </div>
  );
}

export function WalletView() {
  const { address } = useParams<{ address: string }>();
  const q = useQuery(walletQuery(address));
  if (q.isError) return <div className="pt-10"><ErrorNotice title="This wallet's record did not load" body={(q.error as Error).message} onRetry={() => q.refetch()} /></div>;
  if (q.isLoading || !q.data)
    return (
      <>
        <p className="pt-6 text-field-soft">Reading this wallet&apos;s trades from CoinGecko. A wallet nobody has looked up lately takes a few seconds.</p>
        <WalletSkeleton />
      </>
    );
  return <Loaded s={q.data} />;
}

function Loaded({ s }: { s: Summary }) {
  return (
    <div className="grid gap-14 pt-6 lg:grid-cols-[22rem_1fr]">
      <div className="lg:sticky lg:top-8 lg:self-start">
        <ReceiptCard s={s} />
      </div>
      <div className="flex min-w-0 flex-col gap-12">
        <header>
          <p className="text-lg text-field-soft">
            Wallet <span className="font-print text-field-ink" title={s.wallet}>{short(s.wallet, 6)}</span> has{" "}
            {s.tokensTraded === 0 ? "no trades yet" : s.total >= 0 ? "made" : "lost"}
          </p>
          <p className={cn("display mt-2 text-[clamp(4rem,9vw,7.5rem)]", s.total < 0 && "text-field-loss")}>{usd(Math.abs(s.total))}</p>
          <p className="mt-3 text-lg text-field-soft">
            {usd(s.realized, true)} realized across {s.tokensTraded.toLocaleString()} tokens, {usd(s.unrealized, true)} still open.
          </p>
        </header>
        <ClaimPanel s={s} />
        {s.tokensTraded === 0 ? (
          <Notice title="No Solana trades on record" body={<>CoinGecko has no DEX trades for this wallet. You can still claim a $0 receipt, or <Link className="underline underline-offset-4" href="/">look at a real trader</Link>.</>} />
        ) : (
          <Items s={s} />
        )}
      </div>
    </div>
  );
}

/** Every token, itemized like a long receipt. */
function Items({ s }: { s: Summary }) {
  return (
    <section aria-labelledby="items-h">
      <h2 id="items-h" className="display text-5xl">Itemized</h2>
      <p className="mt-2 mb-5 max-w-2xl text-field-soft">
        Each token&apos;s result, best first, worst last. Open one to see who else traded it.
        {s.coverage.read < s.coverage.total && ` This wallet traded ${s.coverage.total.toLocaleString()} tokens; the ${s.coverage.read} biggest are listed and the totals cover all of them.`}
      </p>
      <Paper className="overflow-x-auto px-5 pt-7 pb-9 sm:px-7">
        <table className="w-full min-w-[34rem] text-[15px] uppercase">
          <caption className="sr-only">Tokens traded by this wallet</caption>
          <thead>
            <tr className="text-left text-fade">
              <th scope="col" className="pb-2 font-normal">Item</th>
              <th scope="col" className="pb-2 text-right font-normal">Realized</th>
              <th scope="col" className="pb-2 text-right font-normal">Open</th>
              <th scope="col" className="pb-2 text-right font-normal">Bought at / sold at</th>
            </tr>
          </thead>
          <tbody>
            {s.tokens.map((t) => (
              <tr key={t.address} className="hover:bg-highlight/50">
                <td className="py-1 pr-3">
                  <Link href={`/t/${t.address}`} className={cn("rounded-[2px] hover:underline", focus)} title={`Who else traded ${t.name}`}>
                    {t.symbol || short(t.address)}
                  </Link>
                  {t.held && <span className="ml-2 text-fade normal-case">held</span>}
                </td>
                <td className={cn("py-1 text-right", inkOf(t.realized))}>{usd(t.realized, true)}</td>
                <td className={cn("py-1 text-right", inkOf(t.unrealized))}>{t.unrealized ? usd(t.unrealized, true) : ""}</td>
                <td className="py-1 text-right text-fade normal-case">{price(t.avgBuy)} / {price(t.avgSell)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Rule double />
        <div className="flex items-baseline justify-between text-lg font-bold uppercase">
          <span>Total</span>
          <span className={inkOf(s.total)}>{usd(s.total, true)}</span>
        </div>
        <Rule />
        <Attribution onPaper className="text-[13px]" />
      </Paper>
    </section>
  );
}
