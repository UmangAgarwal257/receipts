// End to end against a running app (BASE, default http://localhost:3007): sign in as a fresh keypair, claim, verify
// both signatures independently, mint, read the NFT back from the chain, and check that forgeries are refused.
//   pnpm e2e:claim
import { readFileSync } from "node:fs";
import bs58 from "bs58";
import { ed25519 } from "@noble/curves/ed25519.js";
import { Keypair } from "@solana/web3.js";
import { verifyToken } from "../src/lib/receipt.ts";

const BASE = process.env.BASE ?? "http://localhost:3007";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const attestPub = bs58.encode(ed25519.getPublicKey(bs58.decode(env.ATTEST_SECRET_KEY)));
let fails = 0;
const ok = (what: string, cond: boolean, d = "") => { if (!cond) fails++; console.log(`${cond ? "ok  " : "FAIL"}  ${what}${d ? ` (${d})` : ""}`); };
const json = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });

const kp = Keypair.generate();
const wallet = kp.publicKey.toBase58();
const sign = (m: string) => bs58.encode(ed25519.sign(new TextEncoder().encode(m), kp.secretKey.slice(0, 32)));

const ch = await json(await fetch(`${BASE}/api/claim?wallet=${wallet}`));
ok("claim: sign-in message issued", ch.status === 200 && ch.body.message.includes(wallet), ch.body.message?.split("\n")[0]);
// Sign-In With Solana: the nonce is letters and digits only (Phantom refuses to show the message otherwise)
ok("claim: nonce is letters and digits, as Sign-In With Solana requires", /^[A-Za-z0-9]{8,}$/.test(ch.body.nonce), ch.body.nonce);

// a forged signature (another key) is refused
const forged = Keypair.generate();
const f = await json(await fetch(`${BASE}/api/claim`, { method: "POST", body: JSON.stringify({ wallet, nonce: ch.body.nonce, at: ch.body.at, signature: bs58.encode(ed25519.sign(new TextEncoder().encode(ch.body.message), forged.secretKey.slice(0, 32))) }) }));
ok("claim: a signature from another key is refused", f.status === 401, f.body.error);
// a nonce issued for another wallet is refused
const other = await json(await fetch(`${BASE}/api/claim?wallet=${forged.publicKey.toBase58()}`));
const g = await json(await fetch(`${BASE}/api/claim`, { method: "POST", body: JSON.stringify({ wallet, nonce: other.body.nonce, at: other.body.at, signature: sign(ch.body.message) }) }));
ok("claim: a nonce issued to another wallet is refused", g.status === 401, g.body.error);

const c = await json(await fetch(`${BASE}/api/claim`, { method: "POST", body: JSON.stringify({ wallet, nonce: ch.body.nonce, at: ch.body.at, signature: sign(ch.body.message) }) }));
ok("claim: signed Receipt returned", c.status === 200 && typeof c.body.token === "string", c.body.error);
const token: string = c.body.token;
const v = verifyToken(token, attestPub);
ok("verify: both signatures check out independently", !!v && v.server && v.wallet);
ok("verify: snapshot names the wallet, $0 record for a fresh wallet", v?.snapshot.w === wallet && v?.snapshot.t === 0);
const [a, b, cc] = token.split(".");
const tampered = JSON.parse(Buffer.from(a, "base64url").toString());
tampered.t = 1_000_000;
const t2 = `${Buffer.from(JSON.stringify(tampered)).toString("base64url")}.${b}.${cc}`;
const vt = verifyToken(t2, attestPub);
ok("verify: an edited total breaks Receipts' signature", !!vt && !vt.server && vt.wallet);

const m = await json(await fetch(`${BASE}/api/mint`, { method: "POST", body: JSON.stringify({ token }) }));
ok("mint: Receipt minted on devnet", m.status === 200 && !!m.body.asset, m.body.error ?? m.body.asset);
const m2 = await json(await fetch(`${BASE}/api/mint`, { method: "POST", body: JSON.stringify({ token }) }));
ok("mint: minting the same Receipt again returns the same asset, no second NFT", m2.body.asset === m.body.asset && m2.body.signature === null);
const mt = await json(await fetch(`${BASE}/api/mint`, { method: "POST", body: JSON.stringify({ token: t2 }) }));
ok("mint: a tampered Receipt is refused", mt.status === 400);

const meta = await json(await fetch(`${BASE}/api/meta/${m.body.asset}`));
ok("meta: NFT metadata rendered from the Receipt stored on chain", meta.status === 200 && meta.body.name?.startsWith("Receipt") && meta.body.image?.includes(m.body.asset), meta.body.name);
const page = await fetch(`${BASE}/r/${m.body.asset}`).then((r) => r.text());
ok("page: /r/<asset> shows a verified Receipt", page.includes("Verified.") && page.includes("How you know it"));
ok("page: X card image set", page.includes(`/api/og/${m.body.asset}`));

console.log(fails ? `\n${fails} FAILED` : "\nall checks passed");
process.exit(fails ? 1 : 0);
