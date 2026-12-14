import { NextResponse } from "next/server";
import { appUrl } from "@/server/chain";

/** Metaplex JSON metadata for the Receipts collection, with absolute links (explorers can't resolve relative ones). */
export function GET() {
  return NextResponse.json(
    {
      name: "Receipts",
      symbol: "RCPT",
      description: "Verified Solana trading records. Each Receipt holds a wallet's PnL (data by CoinGecko API), signed by the wallet and by Receipts, stored on chain.",
      image: `${appUrl()}/apple-icon`,
      external_url: appUrl(),
      properties: { files: [{ uri: `${appUrl()}/apple-icon`, type: "image/png" }], category: "image" },
    },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
