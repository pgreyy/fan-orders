/** Helpers shared by the site deployment and the seed. */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Address, Contract, Keypair, Operation, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { Network } from "../client/src/index.js";

export const CONFIG_FILE = "web/src/config/testnet.json";
export const ENV_FILE = "web/.env.local";
export const ONE = 10_000_000n;

/**
 * Sample rates, units of the currency per dollar. Won and yen: European Central Bank reference rates of 24 December 2026.
 * The others are from 25 December 2026.
 */
export const CURRENCIES = {
  NGN: { name: "Nigerian naira", rate: 1396.5 },
  EUR: { name: "Euro", rate: 0.94 },
  GBP: { name: "British pound", rate: 0.785 },
  PHP: { name: "Philippine peso", rate: 64.1 },
  BRL: { name: "Brazilian real", rate: 5.66 },
  KRW: { name: "Korean won", rate: 1334.75 },
  JPY: { name: "Japanese yen", rate: 161.95 },
};
/** Dollars the exchange can pay out before it has to be topped up. */
export const FLOAT_USD = 10_000_000n;

const started = Date.now();
export const log = (text: string) =>
  console.log(`[${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s] ${text}`);

/** Reads NAME=value lines. */
export function readEnv(file = ENV_FILE): Record<string, string> {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, "utf8").split("\n").flatMap((line) => {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    return match ? [[match[1], match[2].replace(/^"(.*)"$/, "$1")]] : [];
  }));
}

/** Writes values next to the ones already there. Only the owner can read the file. */
export function writeEnv(values: Record<string, string>, file = ENV_FILE) {
  const all = { ...readEnv(file), ...values };
  writeFileSync(file, Object.entries(all).map(([k, v]) => `${k}="${v}"\n`).join(""), { mode: 0o600 });
}

/** Friendbot sometimes answers with a server error. */
export async function fund(net: Network, account: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await net.server.requestAirdrop(account);
    } catch (error) {
      if (attempt === 10) throw new Error(`The testnet faucet did not answer: ${(error as Error).message}`);
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  }
}

export async function deployContract(
  net: Network, deployer: Keypair, wasmHash: Buffer, constructorArgs: xdr.ScVal[], label: string,
): Promise<string> {
  const { value } = await net.submit(deployer, [Operation.createCustomContract({
    address: new Address(deployer.publicKey()), wasmHash, salt: randomBytes(32), constructorArgs,
  })], `deploy ${label}`);
  const id = scValToNative(value!) as string;
  log(`${label}: ${id}`);
  return id;
}

export const mint = (net: Network, minter: Keypair, token: string, to: string[], amount: bigint) =>
  net.submit(minter, [new Contract(token).call(
    "mint_many", nativeToScVal(to.map((id) => new Address(id))), nativeToScVal(amount, { type: "i128" }),
  )], "mint");
