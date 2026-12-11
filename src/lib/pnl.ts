/**
 * A wallet's trading record from CoinGecko's wallet PnL and balances, with the junk taken out.
 *
 * CoinGecko's realized PnL is priced at trade time and is kept as reported. Its unrealized PnL is not used as is: it
 * follows the balance implied by trades, so tokens moved out by transfer still count as held, and illiquid pools give
 * absurd prices (one market-making wallet shows $95.5B of unrealized gains while holding $900 of liquid tokens).
 * Receipts recomputes unrealized PnL from what the wallet really holds now, in pools with at least LIQUIDITY_MIN of
 * reserves: value now minus average buy price times the amount held. So a gain is never more than the holding is
 * worth and a loss never more than it cost. Everything else CoinGecko reported is totalled as excluded and shown.
 */
export const LIQUIDITY_MIN = 10_000;

export type RawTokenStat = {
  address: string;
  name: string;
  symbol: string;
  realized_pnl_usd: string | null;
  unrealized_pnl_usd: string | null;
  average_buy_price_usd: string | null;
  average_sell_price_usd: string | null;
  total_buy_count: number;
  total_sell_count: number;
  total_buy_usd: string | null;
  total_sell_usd: string | null;
};

export type RawBalance = {
  address: string;
  symbol: string;
  balance: string;
  value_usd: string | null;
  total_reserve_in_usd: string | null;
};

export type TokenLine = {
  address: string;
  symbol: string;
  name: string;
  realized: number;
  unrealized: number;
  bought: number;
  sold: number;
  avgBuy: number | null;
  avgSell: number | null;
  trades: number;
  held: boolean;
};

export type Summary = {
  wallet: string;
  realized: number;
  unrealized: number;
  total: number;
  reportedUnrealized: number;
  excludedUnrealized: number;
  excludedTokens: number;
  holdingsUsd: number;
  tokensTraded: number;
  /** Tokens with a realized result, among those read. */
  wins: number;
  losses: number;
  winRate: number | null;
  volumeUsd: number;
  best: TokenLine | null;
  worst: TokenLine | null;
  tokens: TokenLine[];
  /** Token stats read vs. the wallet's total (very active wallets are read up to the first pages). */
  coverage: { read: number; total: number };
  asOf: string;
};

const num = (s: string | number | null | undefined) => {
  if (s === null || s === undefined || s === "") return 0;
  const n = typeof s === "number" ? s : parseFloat(s);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (s: string | null | undefined) => (s === null || s === undefined || s === "" ? null : num(s));

/** WSOL in PnL, native SOL in balances: the same holding. */
const SOL_ALIASES = new Set(["So11111111111111111111111111111111111111112", "11111111111111111111111111111111"]);
const canon = (a: string) => (SOL_ALIASES.has(a) ? "SOL" : a);

export function summarize(input: {
  wallet: string;
  totalRealized: string | number;
  totalUnrealized: string | number;
  totalTokens: number;
  stats: RawTokenStat[];
  balances: RawBalance[];
  asOf?: string;
}): Summary {
  // liquid holdings: a token held now, worth at least $1, in pools with at least LIQUIDITY_MIN
  const liquid = new Map<string, { value: number; amount: number }>();
  let holdingsUsd = 0;
  for (const b of input.balances) {
    const v = num(b.value_usd);
    if (v >= 1 && num(b.total_reserve_in_usd) >= LIQUIDITY_MIN) {
      const k = canon(b.address);
      const prev = liquid.get(k) ?? { value: 0, amount: 0 };
      liquid.set(k, { value: prev.value + v, amount: prev.amount + num(b.balance) });
      holdingsUsd += v;
    }
  }

  // one line per token (stats may come from several pages / sorts)
  const seen = new Map<string, TokenLine>();
  let excludedTokens = 0;
  for (const s of input.stats) {
    if (seen.has(s.address)) continue;
    const reportedU = num(s.unrealized_pnl_usd);
    const held = liquid.get(canon(s.address));
    const avgBuy = numOrNull(s.average_buy_price_usd);
    // unrealized on what is really held: value now - cost of that amount (0 when the cost is unknown, e.g. airdrops)
    const u = held && avgBuy !== null && !SOL_ALIASES.has(s.address) ? held.value - avgBuy * held.amount : 0;
    if (Math.abs(reportedU - u) > 0.01) excludedTokens++;
    seen.set(s.address, {
      address: s.address,
      symbol: s.symbol,
      name: s.name,
      realized: num(s.realized_pnl_usd),
      unrealized: u,
      bought: num(s.total_buy_usd),
      sold: num(s.total_sell_usd),
      avgBuy: numOrNull(s.average_buy_price_usd),
      avgSell: numOrNull(s.average_sell_price_usd),
      trades: (s.total_buy_count ?? 0) + (s.total_sell_count ?? 0),
      held: held !== undefined,
    });
  }
  const tokens = [...seen.values()];
  const realizedLines = tokens.filter((t) => t.realized !== 0 && !SOL_ALIASES.has(t.address));
  const wins = realizedLines.filter((t) => t.realized > 0).length;
  const losses = realizedLines.length - wins;
  const unrealized = tokens.reduce((a, t) => a + t.unrealized, 0);
  const realized = num(input.totalRealized);
  const byPnl = [...tokens].filter((t) => !SOL_ALIASES.has(t.address)).sort((a, b) => b.realized + b.unrealized - (a.realized + a.unrealized));
  const best = byPnl.length && byPnl[0].realized + byPnl[0].unrealized > 0 ? byPnl[0] : null;
  const last = byPnl[byPnl.length - 1];
  const worst = last && last.realized + last.unrealized < 0 ? last : null;

  return {
    wallet: input.wallet,
    realized,
    unrealized,
    total: realized + unrealized,
    reportedUnrealized: num(input.totalUnrealized),
    excludedUnrealized: num(input.totalUnrealized) - unrealized,
    excludedTokens,
    holdingsUsd,
    tokensTraded: input.totalTokens,
    wins,
    losses,
    winRate: realizedLines.length ? wins / realizedLines.length : null,
    volumeUsd: tokens.reduce((a, t) => a + t.bought + t.sold, 0),
    best,
    worst,
    // the 30 best and the 20 worst: a record is its losses too
    tokens: byPnl.length <= 50 ? byPnl : [...byPnl.slice(0, 30), ...byPnl.slice(-20)],
    coverage: { read: tokens.length, total: input.totalTokens },
    asOf: input.asOf ?? new Date().toISOString(),
  };
}

/** "$1.2M", "-$3.4K", "$950" */
export function usd(x: number, signed = false): string {
  const sign = x < 0 ? "-" : signed && x > 0 ? "+" : "";
  const v = Math.abs(x);
  const s =
    v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${(v / 1e3).toFixed(1)}K` : v >= 1 ? v.toFixed(0) : v.toFixed(2);
  return `${sign}$${s}`;
}
