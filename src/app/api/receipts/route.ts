import { NextResponse } from "next/server";
import { verifyToken, type Snapshot } from "@/lib/receipt";
import { attestPublicKey } from "@/server/keys";
import { allReceipts } from "@/server/chain";

export type BoardRow = { asset: string; wallet: string; owner: string; total: number; realized: number; tokens: number; winRate: number | null; at: string; snapshot: Snapshot };

let cached: { at: number; rows: BoardRow[] } | null = null;

/** Every verified Receipt minted so far of a wallet that has traded, read from the chain (the collection), best
 * total first. Cached 60 s. */
export async function GET() {
  try {
    if (!cached || Date.now() - cached.at > 60_000) {
      const key = attestPublicKey();
      const rows = (await allReceipts()).flatMap((r) => {
        const v = verifyToken(r.token, key);
        // the board ranks traders: Receipts of wallets with no trades still verify, but are not listed
        if (!v || !v.server || !v.wallet || v.snapshot.k === 0) return [];
        const s = v.snapshot;
        return [{ asset: r.asset, wallet: s.w, owner: r.owner, total: s.t, realized: s.r, tokens: s.k, winRate: s.wn + s.ls ? s.wn / (s.wn + s.ls) : null, at: s.at, snapshot: s }];
      });
      // one row per wallet: its latest Receipt
      const latest = new Map<string, BoardRow>();
      for (const r of rows) if (!latest.has(r.wallet) || latest.get(r.wallet)!.at < r.at) latest.set(r.wallet, r);
      cached = { at: Date.now(), rows: [...latest.values()].sort((a, b) => b.total - a.total) };
    }
    return NextResponse.json({ rows: cached.rows });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message.slice(0, 200) }, { status: 502 });
  }
}
