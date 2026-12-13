import { NextResponse } from "next/server";
import { CgError, tokenInfo, topTraders } from "@/server/cg";
import { isSolanaAddress } from "@/server/wallet";

const n = (s: string | null | undefined) => (s ? parseFloat(s) || 0 : 0);

/** A token's top 50 traders by realized PnL (CoinGecko top traders, tokens created after Sep 2023), with its info. */
export async function GET(_req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const { mint } = await ctx.params;
  if (!isSolanaAddress(mint)) return NextResponse.json({ error: "That is not a Solana address." }, { status: 400 });
  const info = await tokenInfo(mint).catch(() => null);
  const token = info
    ? { address: mint, name: info.data.attributes.name, symbol: info.data.attributes.symbol, image: info.data.attributes.image_url }
    : { address: mint, name: null, symbol: null, image: null };
  try {
    const t = await topTraders(mint);
    const traders = t.data.attributes.traders.map((x) => ({
      address: x.address,
      realized: n(x.realized_pnl_usd),
      unrealized: n(x.unrealized_pnl_usd),
      bought: n(x.total_buy_usd),
      sold: n(x.total_sell_usd),
      avgBuy: x.average_buy_price_usd ? n(x.average_buy_price_usd) : null,
      avgSell: x.average_sell_price_usd ? n(x.average_sell_price_usd) : null,
      trades: x.total_buy_count + x.total_sell_count,
    }));
    return NextResponse.json({ token, traders, supported: true }, { headers: { "cache-control": "public, max-age=60" } });
  } catch (e) {
    if (e instanceof CgError && e.status === 404) return NextResponse.json({ token, traders: [], supported: false });
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
