import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIQUIDITY_MIN, summarize, usd, type RawBalance, type RawTokenStat } from "./pnl";

const fx = (name: string) => JSON.parse(readFileSync(new URL(`../../test/fixtures/${name}.json`, import.meta.url), "utf8"));

/** Build a summary from recorded CoinGecko responses (two PnL sorts + balances), as the server does. */
function fromFixtures(wallet: string) {
  const a = fx(`pnl-${wallet}`).data.attributes;
  const u = fx(`pnlu-${wallet}`).data.attributes;
  const b = fx(`bal-${wallet}`).data.attributes;
  return summarize({
    wallet,
    totalRealized: a.total_realized_pnl_usd,
    totalUnrealized: a.total_unrealized_pnl_usd,
    totalTokens: a.total_tokens,
    stats: [...a.token_stats, ...u.token_stats] as RawTokenStat[],
    balances: b.balances as RawBalance[],
  });
}

describe("summarize (real CoinGecko responses)", () => {
  const mm = fromFixtures("DCAKxn5PFNN1mBREPWGdk1RXg5aVH9rPErLfBFEi2Emb");
  const trader = fromFixtures("DcgVuxrYHCZQUtLgYSddqL12FKYa2qnWcGGyb1H79thc");

  it("throws out the $95B of paper gains on tokens the wallet does not hold liquidly", () => {
    expect(mm.reportedUnrealized).toBeGreaterThan(9e10);
    expect(mm.unrealized).toBeLessThanOrEqual(mm.holdingsUsd);
    expect(mm.excludedUnrealized).toBeGreaterThan(9e10);
    expect(mm.excludedTokens).toBeGreaterThan(0);
  });

  it("keeps realized PnL exactly as CoinGecko reports it", () => {
    const a = fx("pnl-DCAKxn5PFNN1mBREPWGdk1RXg5aVH9rPErLfBFEi2Emb").data.attributes;
    expect(mm.realized).toBeCloseTo(parseFloat(a.total_realized_pnl_usd), 2);
  });

  it("unrealized gains never exceed what the liquid holdings are worth", () => {
    for (const s of [mm, trader]) {
      expect(s.unrealized).toBeLessThanOrEqual(s.holdingsUsd + 1e-6);
      expect(s.tokens.filter((t) => t.unrealized > 0).reduce((a, t) => a + t.unrealized, 0)).toBeLessThanOrEqual(s.holdingsUsd + 1e-6);
      for (const t of s.tokens) if (!t.held) expect(t.unrealized).toBe(0);
    }
  });

  it("counts wins and losses over realized tokens, with best and worst", () => {
    expect(trader.wins + trader.losses).toBeGreaterThan(0);
    expect(trader.winRate).toBeGreaterThan(0);
    expect(trader.winRate).toBeLessThanOrEqual(1);
    expect(trader.best?.symbol).toBe("boden");
    expect(trader.tokens.length).toBeLessThanOrEqual(50);
    expect(trader.coverage.read).toBeGreaterThan(0);
  });
});

describe("summarize (edge cases)", () => {
  const stat = (address: string, realized: string, unrealized: string | null, avgBuy: string | null = null): RawTokenStat => ({
    address, name: address, symbol: address, realized_pnl_usd: realized, unrealized_pnl_usd: unrealized,
    average_buy_price_usd: avgBuy, average_sell_price_usd: null, total_buy_count: 1, total_sell_count: 1, total_buy_usd: "10", total_sell_usd: "12",
  });
  it("an empty wallet is all zeros, with no win rate", () => {
    const s = summarize({ wallet: "w", totalRealized: 0, totalUnrealized: 0, totalTokens: 0, stats: [], balances: [] });
    expect(s.total).toBe(0);
    expect(s.winRate).toBeNull();
    expect(s.best).toBeNull();
    expect(s.worst).toBeNull();
  });
  it("recomputes unrealized from what is really held, in liquid pools only", () => {
    const s = summarize({
      wallet: "w", totalRealized: "5", totalUnrealized: "1000105", totalTokens: 3,
      stats: [stat("A", "5", "100", "2"), stat("B", "0", "1000000", "1"), stat("C", "-2", "5", "1")],
      balances: [
        // liquid: 10 held worth $40, bought at $2 -> +$20 (CoinGecko said +$100 from a phantom balance)
        { address: "A", symbol: "A", balance: "10", value_usd: "40", total_reserve_in_usd: String(LIQUIDITY_MIN) },
        { address: "B", symbol: "B", balance: "50", value_usd: "50", total_reserve_in_usd: "500" }, // illiquid: excluded
      ],
    });
    expect(s.unrealized).toBe(20);
    expect(s.excludedUnrealized).toBe(1000105 - 20);
    expect(s.excludedTokens).toBe(3);
    expect(s.wins).toBe(1);
    expect(s.losses).toBe(1);
  });
  it("formats USD", () => {
    expect(usd(1234567)).toBe("$1.23M");
    expect(usd(-45200)).toBe("-$45.2K");
    expect(usd(950, true)).toBe("+$950");
    expect(usd(9.5e10)).toBe("$95.00B");
  });
});
