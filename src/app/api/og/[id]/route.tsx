import { ImageResponse } from "next/og";
import { usd } from "@/lib/pnl";
import { short } from "@/lib/format";
import { verifyToken } from "@/lib/receipt";
import { attestPublicKey } from "@/server/keys";
import { receiptFromAsset } from "@/server/chain";

const INK = "#16181d";
const PAPER = "#fbf8ef";
const GAIN = "#22b573";
const LOSS = "#e0483e";
const MUTED = "#6b6f78";

/** The share card (1200x630): what X and others show for a Receipt link. Also the NFT's image. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const token = id.includes(".") ? decodeURIComponent(id) : (await receiptFromAsset(id))?.token;
  const v = token ? verifyToken(token, attestPublicKey()) : null;
  if (!v) return new Response("Not a Receipt", { status: 404 });
  const s = v.snapshot;
  const ok = v.server && v.wallet;
  const color = s.t >= 0 ? GAIN : LOSS;
  const winRate = s.wn + s.ls ? `${Math.round((s.wn / (s.wn + s.ls)) * 100)}%` : "—";
  const row = (k: string, val: string, c = INK) => (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, marginTop: 10 }}>
      <span style={{ color: MUTED }}>{k}</span>
      <span style={{ color: c }}>{val}</span>
    </div>
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: INK, fontFamily: "monospace", padding: 56, gap: 56 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, color: "#f4f2ea" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30 }}>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: GAIN, display: "flex" }} />
            Receipts
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 30, color: "#a3a7b0" }}>Solana trading record</div>
            <div style={{ fontSize: 112, color, fontWeight: 700, letterSpacing: -4 }}>{usd(s.t, true)}</div>
            <div style={{ fontSize: 28, color: "#a3a7b0", marginTop: 8 }}>{`${short(s.w, 6)} · ${s.k} tokens · win rate ${winRate}`}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, color: ok ? GAIN : LOSS }}>
            <div style={{ width: 16, height: 16, borderRadius: 8, background: ok ? GAIN : LOSS, display: "flex" }} />
            {ok ? "Signed by the wallet · verified on Solana" : "Does not verify"}
          </div>
        </div>
        <div style={{ width: 430, background: PAPER, color: INK, display: "flex", flexDirection: "column", padding: "34px 36px", borderRadius: 6 }}>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 22, color: MUTED, letterSpacing: 6 }}>RECEIPTS</div>
          <div style={{ display: "flex", borderTop: `2px dashed ${MUTED}`, margin: "18px 0 6px" }} />
          {row("REALIZED", usd(s.r, true), s.r >= 0 ? GAIN : LOSS)}
          {row("UNREALIZED", usd(s.u, true), s.u >= 0 ? GAIN : LOSS)}
          {row("VOLUME", usd(s.vol))}
          {row("W / L", `${s.wn} / ${s.ls}`)}
          {s.b ? row(`BEST ${s.b[0]}`.slice(0, 16), usd(s.b[1], true), GAIN) : null}
          <div style={{ display: "flex", borderTop: `2px dashed ${MUTED}`, margin: "18px 0 10px" }} />
          <div style={{ display: "flex", fontSize: 18, color: MUTED }}>{new Date(s.at).toISOString().slice(0, 16).replace("T", " ")} UTC</div>
          <div style={{ display: "flex", fontSize: 18, color: MUTED, marginTop: 6 }}>DATA BY COINGECKO API</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": "public, max-age=86400, immutable" } },
  );
}
