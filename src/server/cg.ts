import "server-only";

/**
 * The only place the CoinGecko API key is used. Every browser request goes through route handlers that call this,
 * so the key never reaches the client. Responses are cached in memory per path (CoinGecko itself caches these
 * endpoints for about 60 s), and a 429 or 5xx is retried once.
 */
const BASE = "https://pro-api.coingecko.com/api/v3";

export class CgError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Entry = { at: number; ttl: number; value: Promise<unknown> };
const cache = new Map<string, Entry>();

export async function cgFetch<T>(path: string, params: Record<string, string | number | undefined> = {}, ttlMs = 60_000): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CgError(500, "COINGECKO_API_KEY is not set on the server.");
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
  ).toString();
  const url = `${BASE}${path}${qs ? `?${qs}` : ""}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value as Promise<T>;

  const run = async (): Promise<T> => {
    const BACKOFF = [600, 1500];
    for (let attempt = 0; ; attempt++) {
      let r: Response;
      try {
        r = await fetch(url, {
          headers: { "x-cg-pro-api-key": key, accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(20_000),
        });
      } catch (e) {
        // network error or timeout: retry, then give up
        if (attempt < BACKOFF.length) {
          await new Promise((res) => setTimeout(res, BACKOFF[attempt]));
          continue;
        }
        console.error(`[cg] ${path}: ${(e as Error).message}`);
        throw new CgError(504, "CoinGecko did not answer in time.");
      }
      if (r.ok) return (await r.json()) as T;
      if ((r.status === 429 || r.status >= 500) && attempt < BACKOFF.length) {
        await new Promise((res) => setTimeout(res, BACKOFF[attempt]));
        continue;
      }
      const body = await r.text().catch(() => "");
      if (r.status !== 404) console.error(`[cg] ${path}: ${r.status} ${body.slice(0, 200)}`);
      throw new CgError(r.status, r.status === 404 ? "Not found on CoinGecko." : `CoinGecko answered ${r.status}: ${body.slice(0, 160)}`);
    }
  };
  const value = run();
  cache.set(url, { at: Date.now(), ttl: ttlMs, value });
  value.catch(() => cache.delete(url));
  if (cache.size > 2000) for (const k of [...cache.keys()].slice(0, 500)) cache.delete(k);
  return value;
}

// ---------------------------------------------------------------- response types (the fields Receipts uses)

export type TokenStat = {
  network: string;
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  realized_pnl_usd: string | null;
  unrealized_pnl_usd: string | null;
  average_buy_price_usd: string | null;
  average_sell_price_usd: string | null;
  total_buy_count: number;
  total_sell_count: number;
  total_buy_usd: string | null;
  total_sell_usd: string | null;
};

export type WalletPnl = {
  data: {
    attributes: {
      wallet_address: string;
      total_realized_pnl_usd: string | number;
      total_unrealized_pnl_usd: string | number;
      total_tokens: number;
      token_stats: TokenStat[];
    };
  };
};

export type Balance = {
  address: string;
  token_type: string;
  name: string;
  symbol: string;
  balance: string;
  price_usd: string | null;
  value_usd: string | null;
  total_reserve_in_usd: string | null;
  coingecko_coin_id: string | null;
};

export type WalletBalances = {
  data: { attributes: { total_value_usd: string | number; total_holdings: number; balances: Balance[] } };
};

export type Trader = {
  address: string;
  realized_pnl_usd: string;
  unrealized_pnl_usd: string | null;
  token_balance: string | null;
  average_buy_price_usd: string | null;
  average_sell_price_usd: string | null;
  total_buy_count: number;
  total_sell_count: number;
  total_buy_usd: string | null;
  total_sell_usd: string | null;
};

export type TopTraders = { data: { attributes: { traders: Trader[] } } };

export type TokenInfo = {
  data: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      decimals: number;
      image_url: string | null;
      coingecko_coin_id: string | null;
      twitter_handle: string | null;
      websites: string[];
    };
  };
};

export type TrendingPools = {
  data: {
    id: string;
    attributes: { name: string; base_token_price_usd: string; price_change_percentage: { h24: string }; volume_usd: { h24: string }; reserve_in_usd: string };
    relationships: { base_token: { data: { id: string } } };
  }[];
  included?: { id: string; attributes: { address: string; name: string; symbol: string; image_url: string | null } }[];
};

// ---------------------------------------------------------------- endpoints

/** Wallet records change slowly: kept 5 minutes, so repeat lookups are instant. */
const WALLET_TTL = 5 * 60_000;

export const walletPnl = (address: string, sort: "realized_pnl_usd_desc" | "unrealized_pnl_usd_desc", page = 1) =>
  cgFetch<WalletPnl>(`/onchain/wallets/${address}/pnl`, { networks: "solana", sort, page, per_page: 100 }, WALLET_TTL);

export const walletBalances = (address: string, reserveMin?: number) =>
  cgFetch<WalletBalances>(`/onchain/wallets/${address}/balances`, { networks: "solana", reserve_in_usd_min: reserveMin, value_usd_min: 1 }, WALLET_TTL);

export const topTraders = (token: string) =>
  cgFetch<TopTraders>(`/onchain/networks/solana/tokens/${token}/top_traders`, { traders: 50 });

export const tokenInfo = (token: string) => cgFetch<TokenInfo>(`/onchain/networks/solana/tokens/${token}/info`, {}, 600_000);

export const trendingPools = () =>
  cgFetch<TrendingPools>(`/onchain/networks/solana/trending_pools`, { include: "base_token", duration: "24h" }, 120_000);
