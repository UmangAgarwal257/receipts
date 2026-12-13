import { NextResponse } from "next/server";
import { trendingPools } from "@/server/cg";

/** Trending Solana tokens (from CoinGecko's trending pools), one per base token. */
export async function GET() {
  try {
    const t = await trendingPools();
    const byId = new Map((t.included ?? []).map((i) => [i.id, i.attributes]));
    const seen = new Set<string>();
    const tokens = t.data.flatMap((p) => {
      const base = byId.get(p.relationships.base_token.data.id);
      if (!base || seen.has(base.address)) return [];
      seen.add(base.address);
      return [{ address: base.address, symbol: base.symbol, name: base.name, image: base.image_url, change24h: parseFloat(p.attributes.price_change_percentage.h24) || 0, volume24h: parseFloat(p.attributes.volume_usd.h24) || 0 }];
    });
    return NextResponse.json({ tokens: tokens.slice(0, 12) }, { headers: { "cache-control": "public, max-age=120" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
