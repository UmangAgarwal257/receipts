import { usd, type Summary } from "@/lib/pnl";
import { pct, short } from "@/lib/format";
import { Line, Paper, Rule, Stamp, cn } from "@/components/ui";

/** Ink for an amount: losses print in red, as ledgers do. */
export const inkOf = (x: number) => (x < 0 ? "text-stamp" : undefined);

/**
 * The Receipt, printed on thermal paper. Unclaimed, it is a printout anyone can make; claimed, it carries the stamp.
 * `printing` plays the one page-load moment (print, then stamp) on the home page.
 */
export function ReceiptCard({
  s,
  claimed,
  printing,
  stamp,
  tilt = -1.2,
  className,
}: {
  s: Summary;
  claimed?: { at: string } | null;
  printing?: boolean;
  /** stamp text; claimed Receipts default to "Verified" */
  stamp?: string;
  tilt?: number;
  className?: string;
}) {
  const date = new Date(claimed?.at ?? s.asOf).toISOString().replace("T", " ").slice(0, 16);
  const stampText = stamp ?? (claimed ? "Verified" : null);
  const wl = s.winRate === null ? "n/a" : `${pct(s.winRate)} (${s.wins}W ${s.losses}L)`;
  return (
    <div className={cn("relative mx-auto w-full max-w-[22rem]", className)} style={{ transform: `rotate(${tilt}deg)` }}>
      <Paper className={cn("px-6 pt-8 pb-10 text-[15px] leading-relaxed uppercase", printing && "printing")}>
        <article aria-label={`Receipt for wallet ${s.wallet}`}>
          <header className="text-center">
            <p className="text-2xl font-bold tracking-[0.18em]">RECEIPTS</p>
            <p className="text-fade">Solana trading record</p>
          </header>
          <Rule />
          <Line label="Wallet" value={<span className="normal-case">{short(s.wallet, 5)}</span>} />
          <Line label="Printed" value={`${date} UTC`} />
          <Rule />
          <Line label="Realized PnL" value={usd(s.realized, true)} valueClass={inkOf(s.realized)} />
          <Line label="Unrealized *" value={usd(s.unrealized, true)} valueClass={inkOf(s.unrealized)} />
          <Rule double />
          <Line label="Total" value={usd(s.total, true)} valueClass={inkOf(s.total)} strong />
          <Rule />
          <Line label="Win rate" value={wl} />
          <Line label="Tokens traded" value={s.tokensTraded.toLocaleString("en-US")} />
          <Line label="Volume" value={usd(s.volumeUsd)} />
          {s.best && <Line label={`Best ${s.best.symbol}`} value={usd(s.best.realized + s.best.unrealized, true)} />}
          {s.worst && <Line label={`Worst ${s.worst.symbol}`} value={usd(s.worst.realized + s.worst.unrealized, true)} valueClass="text-stamp" />}
          <Rule />
          <p className="text-[13px] leading-snug normal-case text-fade">
            * Only what this wallet holds now, in pools with $10K+ liquidity.
            {Math.abs(s.excludedUnrealized) >= 1 && ` Left out ${usd(Math.abs(s.excludedUnrealized))} of paper PnL CoinGecko reported on ${s.excludedTokens} tokens.`}
          </p>
          <Rule />
          {stampText && (
            // the stamp gets its own blank band on the paper, so it never covers print
            <div className="flex h-24 items-center justify-center">
              <Stamp tilt={-8} animate={printing} className="text-4xl">{stampText}</Stamp>
            </div>
          )}
          <p className="text-center">{claimed ? "Signed by the wallet" : "Not signed"}</p>
          <p className="text-center text-[13px] text-fade">Data by CoinGecko API</p>
          <Barcode seed={s.wallet} />
        </article>
      </Paper>
    </div>
  );
}

/** A barcode derived from the wallet address (decorative). */
function Barcode({ seed }: { seed: string }) {
  const bars = [...seed].slice(0, 44).map((c) => (c.charCodeAt(0) % 3) + 1);
  return (
    <div className="mt-4 flex h-11 items-stretch justify-center gap-[1.5px]" aria-hidden>
      {bars.map((w, i) => (
        <span key={i} className="bg-ink" style={{ width: w }} />
      ))}
    </div>
  );
}
