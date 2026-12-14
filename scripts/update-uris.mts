// Point the Receipts collection and every Receipt already minted at the app's public URL. Run once after deploying
// (receipts minted before then link to wherever the app ran, e.g. localhost, which explorers and wallets can't reach).
//   APP_URL=https://your-app.vercel.app pnpm update:uris
import { readFileSync } from "node:fs";
import bs58 from "bs58";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { keypairIdentity, publicKey } from "@metaplex-foundation/umi";
import { fetchAssetsByCollection, fetchCollection, mplCore, update, updateCollection } from "@metaplex-foundation/mpl-core";

const APP_URL = (process.env.APP_URL ?? "").replace(/\/$/, "");
if (!/^https:\/\//.test(APP_URL)) {
  console.error("Set APP_URL to the deployed https URL, e.g. APP_URL=https://receipts.vercel.app");
  process.exit(1);
}
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const umi = createUmi(env.SOLANA_RPC_URL || "https://api.devnet.solana.com", "confirmed").use(mplCore());
umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(bs58.decode(env.MINT_AUTHORITY_SECRET_KEY))));
const collectionKey = publicKey(env.COLLECTION_ADDRESS);

const collection = await fetchCollection(umi, collectionKey);
const want = `${APP_URL}/api/collection`;
if (collection.uri !== want) {
  await updateCollection(umi, { collection: collectionKey, uri: want }).sendAndConfirm(umi);
  console.log(`collection -> ${want}`);
}
const assets = await fetchAssetsByCollection(umi, collectionKey);
let changed = 0;
for (const a of assets) {
  const uri = `${APP_URL}/api/meta/${a.publicKey}`;
  if (a.uri === uri) continue;
  await update(umi, { asset: a, collection, uri }).sendAndConfirm(umi);
  changed++;
  console.log(`${a.publicKey} -> ${uri}`);
}
console.log(`done: ${changed} of ${assets.length} receipts updated`);
