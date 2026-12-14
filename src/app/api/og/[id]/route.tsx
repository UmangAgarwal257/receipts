import { ImageResponse } from "next/og";
import { usd } from "@/lib/pnl";
import { short } from "@/lib/format";
import { verifyToken } from "@/lib/receipt";
import { attestPublicKey } from "@/server/keys";
import { receiptFromAsset } from "@/server/chain";

// The Counter (brand.md): cobalt counter, thermal paper, print ink, stamp red. Losses in red; no green.
const COBALT = "#2340D8";
const SOFT = "#CDD5FF";
const LOSS_ON_COBALT = "#FFC2BD";
const PAPER = "#F6F7F3";
const INK = "#1C1C24";
const FADE = "#676A75";
const STAMP = "#D7261F";

/** The share card (1200x630): what X and others show for a Receipt link. Also the NFT's image. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const token = id.includes(".") ? decodeURIComponent(id) : (await receiptFromAsset(id))?.token;
  const v = token ? verifyToken(token, attestPublicKey()) : null;
  if (!v) return new Response("Not a Receipt", { status: 404 });
  const s = v.snapshot;
  const ok = v.server && v.wallet;
  const winRate = s.wn + s.ls ? `${Math.round((s.wn / (s.wn + s.ls)) * 100)}%` : "n/a";
  const row = (k: string, val: string, loss = false) => (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, marginTop: 9 }}>
      <span style={{ color: FADE }}>{k}</span>
      <span style={{ color: loss ? STAMP : INK }}>{val}</span>
    </div>
  );
  const rule = <div style={{ display: "flex", borderTop: `2px dashed ${FADE}`, margin: "14px 0 4px" }} />;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: COBALT, padding: "56px 64px", gap: 56, color: "#fff" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 800, letterSpacing: -1 }}>Receipts</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 30, color: SOFT }}>{s.t < 0 ? "Lost on Solana" : "Made on Solana"}</div>
            <div style={{ fontSize: 132, fontWeight: 800, letterSpacing: -5, lineHeight: 1, color: s.t < 0 ? LOSS_ON_COBALT : "#fff" }}>{usd(Math.abs(s.t))}</div>
            <div style={{ fontSize: 28, color: SOFT, marginTop: 14 }}>{`Wallet ${short(s.w, 4)}, ${s.k} tokens, ${winRate} won`}</div>
          </div>
          <div style={{ display: "flex", fontSize: 24, color: SOFT }}>{ok ? "Signed by the wallet. Verified on Solana." : "This receipt does not verify."}</div>
        </div>
        <div style={{ width: 420, background: PAPER, color: INK, display: "flex", flexDirection: "column", padding: "30px 34px", transform: "rotate(2deg)" }}>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 26, fontWeight: 700, letterSpacing: 6 }}>RECEIPTS</div>
          {rule}
          {row("REALIZED", usd(s.r, true), s.r < 0)}
          {row("UNREALIZED", usd(s.u, true), s.u < 0)}
          {row("VOLUME", usd(s.vol))}
          {row("W / L", `${s.wn} / ${s.ls}`)}
          {s.b ? row(`BEST ${s.b[0]}`.slice(0, 16), usd(s.b[1], true)) : null}
          {rule}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, fontWeight: 700, marginTop: 6 }}>
            <span>TOTAL</span>
            <span style={{ color: s.t < 0 ? STAMP : INK }}>{usd(s.t, true)}</span>
          </div>
          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
            {/* a double-ruled rubber stamp, drawn as two nested borders (the renderer has no "double" style) */}
            <div style={{ display: "flex", border: `3px solid ${ok ? STAMP : FADE}`, padding: 3, transform: "rotate(-8deg)" }}>
              <div style={{ display: "flex", border: `2px solid ${ok ? STAMP : FADE}`, color: ok ? STAMP : FADE, padding: "2px 14px", fontSize: 40, fontWeight: 800, letterSpacing: 4 }}>
                {ok ? "VERIFIED" : "VOID"}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 16, color: FADE }}>DATA BY COINGECKO API</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": "public, max-age=86400, immutable" } },
  );
}
