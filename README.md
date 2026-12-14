# Receipts

**Every PnL screenshot can be faked. A Receipt can't.**

Receipts turns a Solana wallet's real trading record into a **signed, on-chain, re-verifiable card**. Look up any
wallet's PnL (no wallet needed), see who really made money on any long-tail token, and claim your own Receipt by
signing one message: no transaction, no fee, no SOL.

Built for **Long Tail: a CoinGecko API hackathon on Solana** (Consumer Apps track).

## What it does

| | |
|---|---|
| **Wallet record** `/w/<wallet>` | Realized and unrealized PnL, win rate, volume, best and worst token, and every token's PnL with average buy and sell prices. No wallet connection needed. |
| **Junk filter** | CoinGecko's wallet PnL follows the balance implied by trades, so tokens moved out by transfer still look held, and illiquid pools give absurd prices: one real market maker shows **$95B** of unrealized gains while holding **$900** of liquid tokens. Receipts recomputes unrealized PnL from what the wallet *really* holds now, in pools with at least $10K of liquidity (value now minus average buy price × amount held), and shows how much reported paper PnL it excluded. |
| **Claim a Receipt** | Connect, sign one Sign-In With Solana message. Receipts reads the record fresh from CoinGecko, signs the snapshot with its ed25519 key, and mints it to your wallet as a Metaplex Core NFT. Receipts pays the fee. |
| **Verify** `/r/<asset>` | Anyone can open the link: the wallet's signature, Receipts' signature and the on-chain NFT are checked, with a live re-check against CoinGecko ("signed vs now"). It is shareable with an image card for X. |
| **Token leaderboards** `/t/<mint>` | The 50 wallets that made the most on a token (CoinGecko top traders: tokens created after Sep 2023, the long tail), with verified Receipts marked. |
| **Verified traders** | Every Receipt claimed so far, read from the chain, ranked by PnL. |
| **Demo wallet** | An in-browser wallet so judges can run the full sign → mint → verify flow without installing anything (it has no history, so its Receipt is $0). |

## How CoinGecko API is used

All calls go through the server (`src/server/cg.ts`); the API key never reaches the browser. Responses are cached
60 s in memory, and 429 and 5xx answers are retried once.

| Endpoint | Used for |
|---|---|
| `GET /onchain/wallets/{address}/pnl?networks=solana` (sorted by realized and by unrealized PnL) | The whole record: totals and per-token realized/unrealized PnL, average prices, buy/sell volume and counts |
| `GET /onchain/wallets/{address}/balances?networks=solana` | What the wallet really holds, and each holding's pool liquidity (`total_reserve_in_usd`): the junk filter |
| `GET /onchain/networks/solana/tokens/{address}/top_traders?traders=50` | Token leaderboards |
| `GET /onchain/networks/solana/tokens/{address}/info` | Token names and logos |
| `GET /onchain/networks/solana/trending_pools` | "Who's winning on trending tokens" |

The numbers on every Receipt are CoinGecko's, filtered as described, and the card says "Data by CoinGecko API".
The filter logic is pure and tested on recorded CoinGecko responses (`src/lib/pnl.ts`, `src/lib/pnl.test.ts`).

## How Solana is used

* **Sign-In With Solana.** The wallet signs a message naming itself, a server-issued nonce (an HMAC, valid 10 min)
  and the time. No transaction.
* **A Receipt is two signatures over one snapshot.** `token = snapshot . Receipts' ed25519 signature . wallet's
  signature`. The sign-in message is rebuilt from fields inside the snapshot, so anyone can verify both signatures
  with no server or database (`src/lib/receipt.ts`).
* **Minted on Solana.** Each Receipt is a **Metaplex Core** asset in the Receipts collection, minted to the wallet by
  Receipts' mint authority (which pays). The **entire Receipt token is stored on chain** in the asset's Attributes
  plugin, along with the headline numbers. The asset address is derived from the Receipt, so one Receipt can only be
  minted once.
* **Read from the chain.** The NFT metadata, the share image, the verify page and the Verified traders board all read
  the Receipt back from the asset on chain.

Network: devnet for the hackathon (free for judges); the same code mints on mainnet with `NEXT_PUBLIC_SOLANA_CLUSTER=mainnet-beta`.

## Run it

Needs Node 20+, pnpm, a CoinGecko API key (Analyst plan) and a funded devnet keypair at `~/.config/solana/id.json`
(for the one-time setup only).

```sh
pnpm install
cp .env.example .env.local        # set COINGECKO_API_KEY
APP_URL=http://localhost:3000 pnpm setup:devnet   # attestation key, mint authority (3 devnet SOL), collection
pnpm dev                          # http://localhost:3000
```

## Tests

```sh
pnpm test          # unit tests: the junk filter and stats on recorded CoinGecko responses
pnpm e2e:claim     # against a running app: sign in, claim, verify both signatures, mint on devnet, read the NFT back,
                   # and refuse forged signatures, cross-wallet nonces, tampered totals and double mints
```

The UI was also tested end to end in headless Chromium against the production build: search, a real trader's
record, the junk filter, a token leaderboard, unsupported tokens, demo-wallet claim and mint, verification from a
fresh browser, the 375 px layout and the share image.

## Honest limits

* CoinGecko's top traders are in beta and cover tokens created after 1 September 2023 (older tokens such as BONK show
  a clear message instead).
* Realized PnL is CoinGecko's, priced at trade time. Very active wallets (thousands of tokens) have their totals
  covered and their 200 most significant tokens itemized.
* A Receipt proves what the record was when it was claimed and that the wallet's owner claimed it. It is not
  financial advice.
