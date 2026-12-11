import { NextResponse } from "next/server";
import { CgError } from "@/server/cg";
import { isSolanaAddress, walletSummary } from "@/server/wallet";

export async function GET(_req: Request, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "That is not a Solana address." }, { status: 400 });
  try {
    return NextResponse.json(await walletSummary(address), { headers: { "cache-control": "public, max-age=120" } });
  } catch (e) {
    const status = e instanceof CgError ? e.status : 500;
    return NextResponse.json({ error: (e as Error).message }, { status: status === 404 ? 404 : 502 });
  }
}
