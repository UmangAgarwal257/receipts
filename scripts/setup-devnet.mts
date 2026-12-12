// One-time devnet setup: Receipts' attestation key, a mint authority (funded from the CLI wallet), and the
// "Receipts" Metaplex Core collection. Appends the secrets to .env.local (gitignored) and prints the public values.
//
//   pnpm setup:devnet
import { appendFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import bs58 from "bs58";
import { Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { generateSigner, keypairIdentity } from "@metaplex-foundation/umi";
import { createCollection, mplCore } from "@metaplex-foundation/mpl-core";

const envPath = new URL("../.env.local", import.meta.url);
const env = readFileSync(envPath, "utf8");
if (/^COLLECTION_ADDRESS=/m.test(env)) {
  console.log("already set up (.env.local has COLLECTION_ADDRESS)");
  process.exit(0);
}
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const RPC = "https://api.devnet.solana.com";
const conn = new Connection(RPC, "confirmed");
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, "utf8"))));

const attestSeed = ed25519.utils.randomSecretKey();
const mintAuthority = Keypair.generate();
await sendAndConfirmTransaction(
  conn,
  new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: mintAuthority.publicKey, lamports: 3 * LAMPORTS_PER_SOL })),
  [payer],
);

const umi = createUmi(RPC, "confirmed").use(mplCore());
umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(mintAuthority.secretKey)));
const collection = generateSigner(umi);
await createCollection(umi, { collection, name: "Receipts", uri: `${APP_URL}/collection.json` }).sendAndConfirm(umi);

appendFileSync(
  envPath,
  [
    `ATTEST_SECRET_KEY=${bs58.encode(attestSeed)}`,
    `MINT_AUTHORITY_SECRET_KEY=${bs58.encode(mintAuthority.secretKey)}`,
    `COLLECTION_ADDRESS=${collection.publicKey}`,
    `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`,
    `NEXT_PUBLIC_APP_URL=${APP_URL}`,
    "",
  ].join("\n"),
);
console.log(`attest pubkey   ${bs58.encode(ed25519.getPublicKey(attestSeed))}`);
console.log(`mint authority  ${mintAuthority.publicKey.toBase58()} (3 devnet SOL)`);
console.log(`collection      ${collection.publicKey}`);
