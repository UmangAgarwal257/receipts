import "server-only";
import bs58 from "bs58";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { createSignerFromKeypair, keypairIdentity, publicKey, type Umi } from "@metaplex-foundation/umi";
import { create, fetchAsset, fetchAssetsByCollection, fetchCollection, mplCore, type AssetV1 } from "@metaplex-foundation/mpl-core";
import { usd } from "@/lib/pnl";
import type { Snapshot } from "@/lib/receipt";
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

/** Mint the Receipt to its wallet. Idempotent: if this Receipt's asset exists, returns it. */
export async function mintReceipt(token: string, s: Snapshot): Promise<{ asset: string; signature: string | null }> {
  const u = umi();
  const asset = assetSignerFor(token);
  const existing = await u.rpc.getAccount(asset.publicKey);
  if (existing.exists) return { asset: asset.publicKey.toString(), signature: null };
  const collection = await fetchCollection(u, collectionAddress());
  const attrs: [string, string][] = [
    ["wallet", s.w],
    ["total_pnl_usd", String(s.t)],
    ["realized_pnl_usd", String(s.r)],
    ["unrealized_pnl_usd", String(s.u)],
    ["win_rate", s.wn + s.ls ? String(Math.round((s.wn / (s.wn + s.ls)) * 100)) : "n/a"],
    ["tokens_traded", String(s.k)],
    ["claimed_at", s.at],
    ["source", "CoinGecko API"],
    ["receipt", token],
  ];
  const res = await create(u, {
    asset,
    collection,
    owner: publicKey(s.w),
    name: receiptName(s),
    uri: `${appUrl()}/api/meta/${asset.publicKey}`,
    plugins: [{ type: "Attributes", attributeList: attrs.map(([key, value]) => ({ key, value })) }],
  }).sendAndConfirm(u, { confirm: { commitment: "confirmed" } });
  return { asset: asset.publicKey.toString(), signature: bs58.encode(res.signature) };
}

const tokenOf = (a: AssetV1) => a.attributes?.attributeList.find((x) => x.key === "receipt")?.value ?? null;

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
