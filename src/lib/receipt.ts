import { ed25519 } from "@noble/curves/ed25519.js";
import bs58 from "bs58";
import type { Summary } from "./pnl";

/**
 * A Receipt: a snapshot of a wallet's record, signed twice and verifiable by anyone with no server and no database.
 *
 *   token = base64url(snapshot JSON) "." base64url(Receipts' signature) "." base64url(the wallet's signature)
 *
 * - Receipts' key signs the exact snapshot bytes: the numbers are what CoinGecko reported, junk-filtered, at `at`.
 * - The wallet signed a Sign-In message that names the wallet, the nonce and the time (`claimMessage`), all of which
 *   are inside the snapshot: so anyone can rebuild the message and check the wallet's signature too.
 * The token is also stored on chain, in the Receipt NFT's attributes.
 */
export type Snapshot = {
  v: 1;
  /** wallet */
  w: string;
  /** when the Receipt was claimed (ISO) */
  at: string;
  /** the sign-in nonce and the domain it was signed for */
  n: string;
  d: string;
  /** realized, unrealized (liquid), total, USD */
  r: number;
  u: number;
  t: number;
  /** wins, losses, tokens traded, volume USD */
  wn: number;
  ls: number;
  k: number;
  vol: number;
  /** best and worst token: symbol and PnL */
  b: [string, number] | null;
  x: [string, number] | null;
  /** excluded paper PnL and the number of tokens it was on */
  ex: number;
  ext: number;
};

const r2 = (x: number) => Math.round(x * 100) / 100;

export function snapshotOf(s: Summary, claim: { at: string; nonce: string; domain: string }): Snapshot {
  return {
    v: 1,
    w: s.wallet,
    at: claim.at,
    n: claim.nonce,
    d: claim.domain,
    r: r2(s.realized),
    u: r2(s.unrealized),
    t: r2(s.total),
    wn: s.wins,
    ls: s.losses,
    k: s.tokensTraded,
    vol: r2(s.volumeUsd),
    // symbols are capped: the snapshot is stored on chain, where a transaction holds at most 1232 bytes
    b: s.best ? [s.best.symbol.slice(0, 12), r2(s.best.realized + s.best.unrealized)] : null,
    x: s.worst ? [s.worst.symbol.slice(0, 12), r2(s.worst.realized + s.worst.unrealized)] : null,
    ex: r2(s.excludedUnrealized),
    ext: s.excludedTokens,
  };
}

/** The Sign-In With Solana style message the wallet signs. Rebuilt exactly from the snapshot to verify. */
export function claimMessage(wallet: string, nonce: string, at: string, domain: string): string {
  return [
    `${domain} wants you to sign in with your Solana account:`,
    wallet,
    "",
    "Claim my Receipt: I control this wallet and want its trading record signed.",
    "",
    `URI: https://${domain}`,
    "Version: 1",
    `Nonce: ${nonce}`,
    `Issued At: ${at}`,
  ].join("\n");
}

const enc = new TextEncoder();
const b64u = (b: Uint8Array) => Buffer.from(b).toString("base64url");
const unb64u = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));

export function encodeToken(snap: Snapshot, serverSig: Uint8Array, walletSig: Uint8Array): string {
  return `${b64u(enc.encode(JSON.stringify(snap)))}.${b64u(serverSig)}.${b64u(walletSig)}`;
}

/** The bytes Receipts signs: the snapshot JSON exactly as carried in the token. */
export const snapshotBytes = (token: string) => unb64u(token.split(".")[0]);

/** How a Receipt is stored on chain, compactly: the signed snapshot as its exact JSON text (no base64) and the two
 * signatures. `fromParts` rebuilds the same token, byte for byte. */
export function toParts(token: string): { snapshot: string; receiptsSig: string; walletSig: string } {
  const [a, b, c] = token.split(".");
  return { snapshot: new TextDecoder().decode(unb64u(a)), receiptsSig: b, walletSig: c };
}
export function fromParts(p: { snapshot: string; receiptsSig: string; walletSig: string }): string {
  return `${b64u(enc.encode(p.snapshot))}.${p.receiptsSig}.${p.walletSig}`;
}

export type Verified = {
  snapshot: Snapshot;
  /** Receipts' signature over the snapshot is valid */
  server: boolean;
  /** the wallet's signature over the claim message is valid */
  wallet: boolean;
};

/** Decode and check both signatures. `attestPubkey` is Receipts' public key (base58). Never throws. */
export function verifyToken(token: string, attestPubkey: string): Verified | null {
  try {
    const [a, b, c] = token.split(".");
    if (!a || !b || !c) return null;
    const bytes = unb64u(a);
    const snapshot = JSON.parse(new TextDecoder().decode(bytes)) as Snapshot;
    if (snapshot.v !== 1 || typeof snapshot.w !== "string") return null;
    const server = ed25519.verify(unb64u(b), bytes, bs58.decode(attestPubkey));
    const msg = enc.encode(claimMessage(snapshot.w, snapshot.n, snapshot.at, snapshot.d));
    const wallet = ed25519.verify(unb64u(c), msg, bs58.decode(snapshot.w));
    return { snapshot, server, wallet };
  } catch {
    return null;
  }
}

/** A short, stable id for a token (the snapshot's hash would need async crypto; this is display only). */
export function receiptId(token: string): string {
  const sig = token.split(".")[1] ?? "";
  return bs58.encode(unb64u(sig)).slice(0, 10);
}

/** The card's view of a snapshot (the Receipt card renders a Summary). */
export function summaryFromSnapshot(s: Snapshot): Summary {
  const line = (x: [string, number] | null) =>
    x && { address: x[0], symbol: x[0], name: x[0], realized: x[1], unrealized: 0, bought: 0, sold: 0, avgBuy: null, avgSell: null, trades: 0, held: false };
  return {
    wallet: s.w,
    realized: s.r,
    unrealized: s.u,
    total: s.t,
    reportedUnrealized: s.u + s.ex,
    excludedUnrealized: s.ex,
    excludedTokens: s.ext,
    holdingsUsd: 0,
    tokensTraded: s.k,
    wins: s.wn,
    losses: s.ls,
    winRate: s.wn + s.ls ? s.wn / (s.wn + s.ls) : null,
    volumeUsd: s.vol,
    best: line(s.b),
    worst: line(s.x),
    tokens: [],
    coverage: { read: 0, total: s.k },
    asOf: s.at,
  };
}
