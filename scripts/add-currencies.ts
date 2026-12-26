/**
 * Adds the currencies in shared.ts that the live site does not have yet.
 *
 * The exchange lists a token when its admin sets a rate for it, so no contract
 * is replaced and orders are not touched. The code of the new tokens has to be
 * the same as that of the ones already in use.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Address, Contract, Keypair, hash, nativeToScVal } from "@stellar/stellar-sdk";
import { Network } from "../client/src/index.js";
import { CONFIG_FILE, CURRENCIES, FLOAT_USD, ONE, deployContract, log, mint, readEnv } from "./shared.js";

const config = JSON.parse(readFileSync(CONFIG_FILE, "utf8"));
const net = new Network(config.rpcUrl, config.passphrase);
const minter = Keypair.fromSecret(readEnv().MINTER_SECRET);
const wasm = Buffer.from(await net.server.getContractWasmByContractId(config.tokens.NGN));

for (const [code, { name, rate }] of Object.entries(CURRENCIES)) {
  if (config.tokens[code]) continue;
  const scaled = BigInt(Math.round(rate * Number(ONE)));
  const token = await deployContract(net, minter, Buffer.from(hash(wasm)), [new Address(minter.publicKey()).toScVal(),
    nativeToScVal(`Test ${name} (testnet, no value)`), nativeToScVal(`t${code}`)], `t${code}`);
  const supply = await mint(net, minter, token, [config.exchange], FLOAT_USD * scaled);
  const listed = await net.submit(minter, [new Contract(config.exchange).call(
    "set_rate", new Address(token).toScVal(), nativeToScVal(scaled, { type: "i128" }))], "set_rate");
  config.tokens[code] = token;
  config.rates[code] = rate;
  writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2) + "\n");
  log(`t${code}: supply ${supply.hash}, listed ${listed.hash}`);
}
