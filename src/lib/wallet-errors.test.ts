import { describe, expect, it } from "vitest";
import { WalletConnectionError, WalletSignMessageError } from "@solana/wallet-adapter-base";
import { isUserRejection } from "./wallet-errors";

describe("isUserRejection", () => {
  it("treats a cancelled signature as the user's choice (Phantom, Solflare wording and code 4001)", () => {
    expect(isUserRejection(new WalletSignMessageError("User rejected the signing of the message"))).toBe(true);
    expect(isUserRejection(new WalletSignMessageError("User rejected the request.", { code: 4001, message: "User rejected the request." }))).toBe(true);
    expect(isUserRejection(new WalletConnectionError("User rejected the request."))).toBe(true);
    expect(isUserRejection(new WalletConnectionError("Connection closed by user"))).toBe(true);
  });
  it("does not hide real failures", () => {
    expect(isUserRejection(new WalletSignMessageError("Wallet not connected"))).toBe(false);
    expect(isUserRejection(new Error("CoinGecko answered 502"))).toBe(false);
    expect(isUserRejection(null)).toBe(false);
  });
});
