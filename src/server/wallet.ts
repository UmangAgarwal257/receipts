import "server-only";
import { PublicKey } from "@solana/web3.js";
import { summarize, type Summary } from "@/lib/pnl";
import { walletBalances, walletPnl } from "./cg";

export function isSolanaAddress(s: string): boolean {
  try {
    return PublicKey.isOnCurve(new PublicKey(s).toBytes()) || new PublicKey(s).toBase58() === s;
  } catch {
    return false;
  }
}

/** A wallet's summary: CoinGecko PnL read twice (best realized and best unrealized first, 100 tokens each, which
 * covers most wallets entirely) and its balances (for the liquidity filter), in parallel. */
export async function walletSummary(address: string): Promise<Summary> {
  const [byRealized, byUnrealized, balances] = await Promise.all([
    walletPnl(address, "realized_pnl_usd_desc"),
    walletPnl(address, "unrealized_pnl_usd_desc"),
    walletBalances(address),
  ]);
  const a = byRealized.data.attributes;
  return summarize({
    wallet: address,
    totalRealized: a.total_realized_pnl_usd,
    totalUnrealized: a.total_unrealized_pnl_usd,
    totalTokens: a.total_tokens,
    stats: [...a.token_stats, ...byUnrealized.data.attributes.token_stats],
    balances: balances.data.attributes.balances,
  });
}
