import {
  BaseMessageSignerWalletAdapter,
  WalletNotConnectedError,
  WalletReadyState,
  isVersionedTransaction,
  type WalletName,
} from "@solana/wallet-adapter-base";
import { Keypair, type Transaction, type TransactionVersion, type VersionedTransaction } from "@solana/web3.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import bs58 from "bs58";

export const DemoWalletName = "Demo wallet (no history)" as WalletName<"Demo wallet (no history)">;
const KEY = "receipts-demo-wallet";

/**
 * A wallet for trying the claim flow without installing one: a key made in this browser and kept in localStorage.
 * It has no trading history, so its Receipt is $0, but every step (sign in, signed snapshot, mint on Solana) is real.
 * It only ever signs Receipts' sign-in message: Receipts never asks it for a transaction.
 */
export class DemoWalletAdapter extends BaseMessageSignerWalletAdapter {
  name = DemoWalletName;
  url = "https://github.com/anza-xyz/wallet-adapter";
  icon =
    "data:image/svg+xml;base64," +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#22b573"/><path d="M10 9h12v15l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z" fill="#16181d"/></svg>');
  readonly supportedTransactionVersions: ReadonlySet<TransactionVersion> = new Set(["legacy", 0] as TransactionVersion[]);
  private kp: Keypair | null = null;

  get connecting() {
    return false;
  }
  get publicKey() {
    return this.kp?.publicKey ?? null;
  }
  get readyState() {
    return typeof window === "undefined" ? WalletReadyState.Unsupported : WalletReadyState.Loadable;
  }

  async connect() {
    let kp: Keypair | null = null;
    try {
      const s = localStorage.getItem(KEY);
      if (s) kp = Keypair.fromSecretKey(bs58.decode(s));
    } catch {
      kp = null;
    }
    if (!kp) {
      kp = Keypair.generate();
      try {
        localStorage.setItem(KEY, bs58.encode(kp.secretKey));
      } catch {
        /* private mode: this page only */
      }
    }
    this.kp = kp;
    this.emit("connect", kp.publicKey);
  }

  async disconnect() {
    this.kp = null;
    this.emit("disconnect");
  }

  async signMessage(message: Uint8Array): Promise<Uint8Array> {
    if (!this.kp) throw new WalletNotConnectedError();
    return ed25519.sign(message, this.kp.secretKey.slice(0, 32));
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (!this.kp) throw new WalletNotConnectedError();
    if (isVersionedTransaction(tx)) tx.sign([this.kp]);
    else tx.partialSign(this.kp);
    return tx;
  }
}
