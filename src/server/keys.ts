import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519.js";
import bs58 from "bs58";

/** Receipts' attestation key (ed25519): signs snapshots. ATTEST_SECRET_KEY is a base58 32-byte seed. */
function attestSeed(): Uint8Array {
  const s = process.env.ATTEST_SECRET_KEY;
  if (!s) throw new Error("ATTEST_SECRET_KEY is not set on the server.");
  const b = bs58.decode(s);
  return b.length === 64 ? b.slice(0, 32) : b;
}

export const attestPublicKey = () => bs58.encode(ed25519.getPublicKey(attestSeed()));
export const attestSign = (msg: Uint8Array) => ed25519.sign(msg, attestSeed());

/** A stateless sign-in nonce: issue time and an HMAC of (wallet, time). Valid for NONCE_TTL. */
const NONCE_TTL_MS = 10 * 60 * 1000;
const mac = (wallet: string, ts: string) => createHmac("sha256", attestSeed()).update(`nonce|${wallet}|${ts}`).digest("base64url").slice(0, 22);

export function issueNonce(wallet: string): { nonce: string; at: string } {
  const ts = Date.now().toString();
  return { nonce: `${ts}-${mac(wallet, ts)}`, at: new Date(Number(ts)).toISOString() };
}

export function checkNonce(wallet: string, nonce: string, at: string): string | null {
  const [ts, m] = nonce.split("-");
  if (!ts || !m) return "Malformed nonce.";
  const want = Buffer.from(mac(wallet, ts));
  const got = Buffer.from(m);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return "This sign-in was not issued by Receipts.";
  if (new Date(Number(ts)).toISOString() !== at) return "The sign-in time does not match.";
  if (Date.now() - Number(ts) > NONCE_TTL_MS) return "This sign-in expired. Sign again.";
  return null;
}

/** A seed for the Receipt NFT's address, derived from the Receipt: the same Receipt can only ever be minted once. */
export const assetSeedFor = (token: string) => createHash("sha256").update(attestSeed()).update("asset|").update(token).digest().subarray(0, 32);
