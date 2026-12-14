import { NextResponse } from "next/server";
import { tokenInfo } from "@/server/cg";
import { isSolanaAddress } from "@/server/wallet";

/** What a pasted address is, so one search box can open the right page. Asked of Solana mainnet (where the trades
 * are): a mint of SPL Token or Token-2022 is a token; an account the System program owns, or none at all, is a
 * wallet; a token account or a program is neither. Answers are cached: what an address is rarely changes. */
export type Resolved =
  | { kind: "wallet" }
  | { kind: "token"; name: string | null; symbol: string | null }
  | { kind: "token-account"; owner: string | null }
  | { kind: "program" };

const RPC = process.env.SOLANA_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);
const cache = new Map<string, Resolved>();

export async function GET(_req: Request, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "That is not a Solana address." }, { status: 400 });
  const hit = cache.get(address);
  if (hit) return NextResponse.json(hit);
  try {
    const r = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [address, { encoding: "jsonParsed", commitment: "confirmed" }] }),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json();
    const v = j?.result?.value as { owner: string; executable: boolean; data: { parsed?: { type?: string; info?: { owner?: string } } } } | null;
    let out: Resolved;
    if (!v || v.owner === "11111111111111111111111111111111") out = { kind: "wallet" };
    else if (v.executable) out = { kind: "program" };
    else if (TOKEN_PROGRAMS.has(v.owner) && v.data?.parsed?.type === "mint") {
      const info = await tokenInfo(address).catch(() => null);
      out = { kind: "token", name: info?.data.attributes.name ?? null, symbol: info?.data.attributes.symbol ?? null };
    } else if (TOKEN_PROGRAMS.has(v.owner)) out = { kind: "token-account", owner: v.data?.parsed?.info?.owner ?? null };
    // anything else (e.g. a PDA of some program) is most likely being asked about as a wallet
    else out = { kind: "wallet" };
    cache.set(address, out);
    if (cache.size > 5000) cache.delete(cache.keys().next().value!);
    return NextResponse.json(out, { headers: { "cache-control": "public, max-age=3600" } });
  } catch {
    // if Solana does not answer, the search still works: treat it as a wallet
    return NextResponse.json({ kind: "wallet" } satisfies Resolved, { status: 200 });
  }
}
