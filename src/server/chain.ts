import "server-only";
import bs58 from "bs58";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { createSignerFromKeypair, keypairIdentity, publicKey, type Umi } from "@metaplex-foundation/umi";
import { addPlugin, create, fetchAsset, fetchAssetsByCollection, fetchCollection, mplCore, type AssetV1 } from "@metaplex-foundation/mpl-core";
import { usd } from "@/lib/pnl";
import { fromParts, toParts, type Snapshot } from "@/lib/receipt";
import { assetSeedFor } from "./keys";

/**
 * The Receipt NFTs: Metaplex Core assets in one collection, minted by Receipts' mint authority (which pays) to the
 * claiming wallet. The whole Receipt token is stored on chain in the asset's Attributes plugin, so the record and
 * both signatures live on Solana; the metadata URI only renders it.
 */
export const CLUSTER = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta" ? "mainnet-beta" : "devnet";
const RPC = process.env.SOLANA_RPC_URL || process.env.NEXT_PUBLIC_SOLANA_RPC || `https://api.${CLUSTER}.solana.com`;

let umiSingleton: Umi | null = null;
export function umi(): Umi {
  if (umiSingleton) return umiSingleton;
  const s = process.env.MINT_AUTHORITY_SECRET_KEY;
  if (!s) throw new Error("MINT_AUTHORITY_SECRET_KEY is not set on the server.");
  const u = createUmi(RPC, "confirmed").use(mplCore());
  const kp = u.eddsa.createKeypairFromSecretKey(bs58.decode(s));
  u.use(keypairIdentity(kp));
  umiSingleton = u;
  return u;
}

export const collectionAddress = () => {
  const c = process.env.COLLECTION_ADDRESS;
  if (!c) throw new Error("COLLECTION_ADDRESS is not set on the server.");
  return publicKey(c);
};

export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** The asset address a Receipt token mints to (deterministic: one asset per Receipt). */
export function assetSignerFor(token: string) {
  const u = umi();
  return createSignerFromKeypair(u, u.eddsa.createKeypairFromSeed(assetSeedFor(token)));
}

export function receiptName(s: Snapshot) {
  return `Receipt ${usd(s.t, true)}`.slice(0, 32);
}

/** The Receipt's on-chain attributes: the signed snapshot as exact JSON and both signatures (every number is inside
 * the snapshot), plus the total for wallets that show attributes. */
function receiptAttributes(token: string, s: Snapshot) {
  const p = toParts(token);
  return [
    { key: "total_pnl_usd", value: String(s.t) },
    { key: "snapshot", value: p.snapshot },
    { key: "receipts_sig", value: p.receiptsSig },
    { key: "wallet_sig", value: p.walletSig },
  ];
}

export class MintError extends Error {}

/** Mint the Receipt to its wallet. Idempotent: if this Receipt's asset exists, returns it. A Solana transaction holds
 * at most 1232 bytes: when the Receipt and the mint don't fit in one, the asset is created first and the Receipt is
 * attached in a second transaction. */
export async function mintReceipt(token: string, s: Snapshot): Promise<{ asset: string; signature: string | null }> {
  const u = umi();
  const asset = assetSignerFor(token);
  const existing = await u.rpc.getAccount(asset.publicKey);
  if (existing.exists) {
    // a mint interrupted between its two transactions: finish it
    const a = await fetchAsset(u, asset.publicKey);
    if (!tokenOf(a)) {
      const collection = await fetchCollection(u, collectionAddress());
      await addPlugin(u, { asset: asset.publicKey, collection: collection.publicKey, plugin: { type: "Attributes", attributeList: receiptAttributes(token, s) } }).sendAndConfirm(u);
    }
    return { asset: asset.publicKey.toString(), signature: null };
  }
  const collection = await fetchCollection(u, collectionAddress());
  const base = {
    asset,
    collection,
    owner: publicKey(s.w),
    name: receiptName(s),
    uri: `${appUrl()}/api/meta/${asset.publicKey}`,
  };
  const attributes = { type: "Attributes" as const, attributeList: receiptAttributes(token, s) };
  try {
    const oneTx = create(u, { ...base, plugins: [attributes] });
    if (oneTx.fitsInOneTransaction(u)) {
      const res = await oneTx.sendAndConfirm(u, { confirm: { commitment: "confirmed" } });
      return { asset: asset.publicKey.toString(), signature: bs58.encode(res.signature) };
    }
    const res = await create(u, base).sendAndConfirm(u, { confirm: { commitment: "confirmed" } });
    await addPlugin(u, { asset: asset.publicKey, collection: collection.publicKey, plugin: attributes }).sendAndConfirm(u, { confirm: { commitment: "confirmed" } });
    return { asset: asset.publicKey.toString(), signature: bs58.encode(res.signature) };
  } catch (e) {
    const m = (e as Error).message ?? "";
    if (/insufficient|lamports|0x1\b/i.test(m)) throw new MintError("Receipts' minting wallet is out of devnet SOL. Your Receipt is still valid; try minting again later.");
    if (/blockhash|timeout|429|fetch failed/i.test(m)) throw new MintError("Solana devnet is busy. Your Receipt is still valid; try minting again in a minute.");
    throw new MintError("Solana refused the mint. Your Receipt is still valid; try again.");
  }
}

/** The Receipt token stored in an asset: compact parts (snapshot + two signatures), or the whole token as minted by
 * the first version. */
function tokenOf(a: AssetV1): string | null {
  const list = a.attributes?.attributeList ?? [];
  const get = (k: string) => list.find((x) => x.key === k)?.value;
  const snapshot = get("snapshot");
  const receiptsSig = get("receipts_sig");
  const walletSig = get("wallet_sig");
  if (snapshot && receiptsSig && walletSig) return fromParts({ snapshot, receiptsSig, walletSig });
  return get("receipt") ?? null;
}

/** The Receipt token stored in an asset of the collection, or null. */
export async function receiptFromAsset(address: string): Promise<{ token: string; owner: string } | null> {
  try {
    const a = await fetchAsset(umi(), publicKey(address));
    const inCollection = a.updateAuthority.type === "Collection" && a.updateAuthority.address === collectionAddress();
    const token = tokenOf(a);
    return inCollection && token ? { token, owner: a.owner.toString() } : null;
  } catch {
    return null;
  }
}

/** Every Receipt minted so far, read from the chain (the collection's assets). */
export async function allReceipts(): Promise<{ asset: string; owner: string; token: string }[]> {
  const assets = await fetchAssetsByCollection(umi(), collectionAddress(), { skipDerivePlugins: false });
  return assets.flatMap((a) => {
    const token = tokenOf(a);
    return token ? [{ asset: a.publicKey.toString(), owner: a.owner.toString(), token }] : [];
  });
}

export const explorer = (kind: "address" | "tx", id: string) =>
  `https://explorer.solana.com/${kind}/${id}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
