import { NextResponse } from "next/server";
import bs58 from "bs58";
import { ed25519 } from "@noble/curves/ed25519.js";
import { claimMessage, encodeToken, snapshotOf } from "@/lib/receipt";
import { attestSign, checkNonce, issueNonce } from "@/server/keys";
import { isSolanaAddress, walletSummary } from "@/server/wallet";

const domainOf = (req: Request) => new URL(req.url).host;

/** Step 1: the message to sign, with a fresh nonce. */
export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  if (!isSolanaAddress(wallet)) return NextResponse.json({ error: "That is not a Solana address." }, { status: 400 });
  const { nonce, at } = issueNonce(wallet);
  return NextResponse.json({ nonce, at, message: claimMessage(wallet, nonce, at, domainOf(req)) });
}

/** Step 2: check the wallet's signature, read its record fresh from CoinGecko, and sign the snapshot. */
export async function POST(req: Request) {
  let body: { wallet?: string; nonce?: string; at?: string; signature?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const { wallet = "", nonce = "", at = "", signature = "" } = body;
  if (!isSolanaAddress(wallet)) return NextResponse.json({ error: "That is not a Solana address." }, { status: 400 });
  const bad = checkNonce(wallet, nonce, at);
  if (bad) return NextResponse.json({ error: bad }, { status: 401 });
  const domain = domainOf(req);
  const msg = new TextEncoder().encode(claimMessage(wallet, nonce, at, domain));
  let sig: Uint8Array;
  try {
    sig = bs58.decode(signature);
  } catch {
    return NextResponse.json({ error: "Bad signature encoding." }, { status: 400 });
  }
  if (sig.length !== 64 || !ed25519.verify(sig, msg, bs58.decode(wallet)))
    return NextResponse.json({ error: "The signature does not match this wallet." }, { status: 401 });

  try {
    const summary = await walletSummary(wallet);
    const snap = snapshotOf(summary, { at, nonce, domain });
    const bytes = new TextEncoder().encode(JSON.stringify(snap));
    const token = encodeToken(snap, attestSign(bytes), sig);
    return NextResponse.json({ token });
  } catch (e) {
    return NextResponse.json({ error: `Could not read the record: ${(e as Error).message}` }, { status: 502 });
  }
}
