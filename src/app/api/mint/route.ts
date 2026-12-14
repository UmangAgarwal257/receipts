import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/receipt";
import { attestPublicKey } from "@/server/keys";
import { MintError, explorer, mintReceipt } from "@/server/chain";

/** Mint a valid Receipt to its wallet (Receipts pays). Idempotent per Receipt. */
export async function POST(req: Request) {
  const { token } = (await req.json().catch(() => ({}))) as { token?: string };
  const v = token ? verifyToken(token, attestPublicKey()) : null;
  if (!token || !v || !v.server || !v.wallet) return NextResponse.json({ error: "Not a valid Receipt." }, { status: 400 });
  try {
    const { asset, signature } = await mintReceipt(token, v.snapshot);
    return NextResponse.json({ asset, signature, explorer: explorer("address", asset) });
  } catch (e) {
    console.error("[mint]", e);
    return NextResponse.json({ error: e instanceof MintError ? e.message : "Solana refused the mint. Your Receipt is still valid; try again." }, { status: 502 });
  }
}
