"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { usd } from "@/lib/pnl";
import { price, short } from "@/lib/format";
import { inkOf } from "@/components/receipt-card";
import { usePrefetchWallet } from "@/lib/queries";
import { Attribution, ErrorNotice, Notice, Paper, Rule, Skeleton, cn, focus } from "@/components/ui";

type Row = { address: string; realized: number; unrealized: number; bought: number; sold: number; avgBuy: number | null; avgSell: number | null; trades: number };
type Data = { token: { address: string; name: string | null; symbol: string | null; image: string | null }; traders: Row[]; supported: boolean };
type Board = { rows: { wallet: string; asset: string }[] };

export function TokenView() {
  const { mint } = useParams<{ mint: string }>();
  const prefetch = usePrefetchWallet();
  const q = useQuery({
    queryKey: ["token", mint],
    queryFn: async () => {
      const r = await fetch(`/api/token/${mint}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      return j as Data;
    },
  });
  const board = useQuery({ queryKey: ["board"], queryFn: async () => (await (await fetch("/api/receipts")).json()) as Board });
  const verified = new Map((board.data?.rows ?? []).map((r) => [r.wallet, r.asset]));
  const t = q.data?.token;
  const name = t?.symbol ?? short(mint);
  const won = q.data?.traders.reduce((a, r) => a + Math.max(0, r.realized), 0) ?? 0;

  return (
    <div className="flex flex-col gap-10 pt-6">
      <header className="flex flex-wrap items-end gap-x-8 gap-y-4">
        {t?.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.image} alt="" className="size-24 rounded-full ring-4 ring-paper" />
        )}
        <div>
          <h1 className="display text-[clamp(4rem,10vw,8rem)]">{name}</h1>
          <p className="mt-2 max-w-2xl text-lg text-field-soft">
            {q.data?.supported && q.data.traders.length
              ? `The ${q.data.traders.length} wallets that made the most on ${t?.name ?? "this token"}, ${usd(won)} between them.`
              : `Who made the most on ${t?.name ?? "this token"}.`}
          </p>
        </div>
      </header>
      {q.isError ? (
        <ErrorNotice title="This token's traders did not load" body={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : q.isLoading || !q.data ? (
        <Skeleton paper className="h-[36rem] max-w-3xl" />
      ) : !q.data.supported ? (
        <Notice
          title="No trader data for this token"
          body="CoinGecko tracks top traders for tokens launched after 1 September 2023, excluding stablecoins and wrapped SOL. Older tokens like this one aren't covered. Pick a newer one from the trending list."
          action={<Link href="/" className={cn("underline underline-offset-4", focus)}>Trending tokens</Link>}
        />
      ) : (
        <Paper outer="max-w-4xl" className="overflow-x-auto px-5 pt-8 pb-10 sm:px-8">
          <p className="text-center text-2xl font-bold tracking-[0.18em] uppercase">Top traders</p>
          <p className="text-center text-fade uppercase">{name} / items: {q.data.traders.length}</p>
          <Rule />
          <table className="w-full min-w-[38rem] text-[15px] uppercase">
            <caption className="sr-only">Top traders of {name}</caption>
            <thead>
              <tr className="text-left text-fade">
                <th scope="col" className="pb-2 font-normal">#</th>
                <th scope="col" className="pb-2 font-normal">Wallet</th>
                <th scope="col" className="pb-2 text-right font-normal">Realized</th>
                <th scope="col" className="pb-2 text-right font-normal">Bought / sold</th>
                <th scope="col" className="pb-2 text-right font-normal">Avg buy / sell</th>
              </tr>
            </thead>
            <tbody>
              {q.data.traders.map((r, i) => (
                <tr key={r.address} className="hover:bg-highlight/50">
                  <td className="py-1 pr-2 text-fade">{String(i + 1).padStart(2, "0")}</td>
                  <td className="py-1 pr-3">
                    <Link href={`/w/${r.address}`} onPointerEnter={() => prefetch(r.address)} onFocus={() => prefetch(r.address)} className={cn("rounded-[2px] normal-case hover:underline", focus)}>{short(r.address, 5)}</Link>
                    {verified.has(r.address) && (
                      <Link href={`/r/${verified.get(r.address)}`} className={cn("ml-2 font-bold text-stamp", focus)} title="Has a verified receipt">verified</Link>
                    )}
                  </td>
                  <td className={cn("py-1 text-right font-bold", inkOf(r.realized))}>{usd(r.realized, true)}</td>
                  <td className="py-1 text-right text-fade">{usd(r.bought)} / {usd(r.sold)}</td>
                  <td className="py-1 text-right text-fade normal-case">{price(r.avgBuy)} / {price(r.avgSell)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Rule />
          <p className="text-[13px] text-fade">Market makers and bots show up here too. Open a wallet to see its whole record. Top traders data is in beta at CoinGecko.</p>
          <Attribution onPaper className="mt-1 text-[13px]" />
        </Paper>
      )}
    </div>
  );
}
