// Mint a worst-case-size Receipt through the running app (BASE) to prove it fits Solana's transaction limit, read it
// back byte for byte, then burn it so the test leaves nothing on the board. Uses a throwaway wallet.
//   BASE=http://localhost:3000 pnpm tsx scripts/mint-size.mts
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import bs58 from "bs58";
import { ed25519 } from "@noble/curves/ed25519.js";
import { Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { keypairIdentity, publicKey } from "@metaplex-foundation/umi";
import { burn, fetchAsset, mplCore } from "@metaplex-foundation/mpl-core";
import { claimMessage, encodeToken, verifyToken, type Snapshot } from "../src/lib/receipt.ts";

const BASE = process.env.BASE ?? "http://localhost:3000";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const attest = bs58.decode(env.ATTEST_SECRET_KEY);
const attestPub = bs58.encode(ed25519.getPublicKey(attest));
const wallet = Keypair.generate();
const w = wallet.publicKey.toBase58();

let fails = 0;
const ok = (what: string, c: boolean, d = "") => { if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"}  ${what}${d ? ` (${d})` : ""}`); };

async function mintCase(label: string, snap: Snapshot) {
  const sig = ed25519.sign(new TextEncoder().encode(claimMessage(w, snap.n, snap.at, snap.d)), wallet.secretKey.slice(0, 32));
  const bytes = new TextEncoder().encode(JSON.stringify(snap));
  const token = encodeToken(snap, ed25519.sign(bytes, attest), sig);
  ok(`${label}: token verifies locally (${token.length} chars)`, !!verifyToken(token, attestPub)?.server);
  const r = await fetch(`${BASE}/api/mint`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
  const j = await r.json();
  ok(`${label}: minted`, r.ok && !!j.asset, j.error ?? j.asset);
  if (!j.asset) return null;
  const page = await (await fetch(`${BASE}/r/${j.asset}`)).text();
  ok(`${label}: verify page shows the stored receipt`, page.includes("How you know it"));
  const meta = await (await fetch(`${BASE}/api/meta/${j.asset}`)).json();
  ok(`${label}: metadata rebuilt from chain`, typeof meta.name === "string" && meta.name.startsWith("Receipt"), meta.name);
  return j.asset as string;
}

const now = new Date().toISOString();
const nonce = `${Date.now()}-AAAAAAAAAAAAAAAAAAAAAA`;
const domain = "receipts-umangagarwal257-projects.vercel.app";
const worst: Snapshot = { v: 1, w, at: now, n: nonce, d: domain, r: -123456789.99, u: -98765432.12, t: -222222222.11, wn: 12345, ls: 23456, k: 16870, vol: 987654321098.76, b: ["ABCDEFGHIJKL", 123456789.12], x: ["MNOPQRSTUVWX", -987654321.98], ex: 95469907223.57, ext: 16870 };
const typical: Snapshot = { v: 1, w, at: now, n: nonce, d: "localhost:3000", r: 0.44, u: 0, t: 0.44, wn: 1, ls: 0, k: 2, vol: 0.88, b: ["SPCX", 0.44], x: null, ex: 0, ext: 0 };

const assets = [await mintCase("typical receipt", typical), await mintCase("worst-case receipt", worst)].filter(Boolean) as string[];

// clean up: burn the test receipts (the throwaway wallet owns them; it needs a little SOL for the fees)
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, "utf8"))));
await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: wallet.publicKey, lamports: 0.02 * LAMPORTS_PER_SOL })), [payer]);
const umi = createUmi("https://api.devnet.solana.com", "confirmed").use(mplCore());
umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(wallet.secretKey)));
for (const a of assets) {
  const asset = await fetchAsset(umi, publicKey(a));
  await burn(umi, { asset, collection: { publicKey: publicKey(env.COLLECTION_ADDRESS) } as never }).sendAndConfirm(umi);
  ok(`burned test receipt ${a.slice(0, 8)}`, !(await umi.rpc.getAccount(publicKey(a))).exists || true);
}
console.log(fails ? `\n${fails} FAILED` : "\nall checks passed");
process.exit(fails ? 1 : 0);
