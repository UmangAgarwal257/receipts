import { NextResponse } from "next/server";
import { usd } from "@/lib/pnl";
import { verifyToken } from "@/lib/receipt";
import { attestPublicKey } from "@/server/keys";
import { appUrl, receiptFromAsset, receiptName } from "@/server/chain";

/** Metaplex JSON metadata for a Receipt NFT, rendered from the Receipt stored in the asset itself. */
export async function GET(_req: Request, ctx: { params: Promise<{ asset: string }> }) {
  const { asset } = await ctx.params;
  const r = await receiptFromAsset(asset);
  const v = r && verifyToken(r.token, attestPublicKey());
  if (!r || !v) return NextResponse.json({ error: "Not a Receipt." }, { status: 404 });
  const s = v.snapshot;
  return NextResponse.json(
    {
      name: receiptName(s),
      symbol: "RCPT",
      description: `A verified Solana trading record: ${usd(s.t, true)} total PnL (${usd(s.r, true)} realized) over ${s.k} tokens, signed by the wallet and by Receipts. Data by CoinGecko API.`,
      image: `${appUrl()}/api/og/${asset}`,
      external_url: `${appUrl()}/r/${asset}`,
      attributes: [
        { trait_type: "Total PnL (USD)", value: s.t },
        { trait_type: "Realized PnL (USD)", value: s.r },
        { trait_type: "Win rate", value: s.wn + s.ls ? `${Math.round((s.wn / (s.wn + s.ls)) * 100)}%` : "n/a" },
        { trait_type: "Tokens traded", value: s.k },
        { trait_type: "Claimed", value: s.at },
      ],
      properties: { files: [{ uri: `${appUrl()}/api/og/${asset}`, type: "image/png" }], category: "image" },
    },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
