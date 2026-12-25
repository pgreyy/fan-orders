import "server-only";
import { Address, Keypair, StrKey, hash, xdr } from "@stellar/stellar-sdk";
import { Client } from "smart-account-kit-bindings";
import config from "../config/testnet.json";

export const ACCOUNT_WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
export const VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";
/** Public key the Smart Account Kit makes every account from. It holds nothing. */
export const DEPLOYER = Keypair.fromRawEd25519Seed(
  hash(new TextEncoder().encode("openzeppelin-smart-account-kit"))).publicKey();

/** The account that belongs to a passkey. Worked out here, never taken from the browser. */
export function accountOf(credentialId: Uint8Array): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
    networkId: hash(new TextEncoder().encode(config.passphrase)),
    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({
      address: Address.fromString(DEPLOYER).toScAddress(), salt: hash(credentialId),
    })),
  }));
  return StrKey.encodeContract(hash(preimage.toXdr()));
}

/** The passkey's public key as stored on the account's own contract, or null. */
export async function publicKeyOf(account: string, credentialId: Uint8Array): Promise<Uint8Array | null> {
  const client = new Client({ contractId: account, networkPassphrase: config.passphrase, rpcUrl: config.rpcUrl });
  try {
    const { result } = await client.get_context_rule({ context_rule_id: 0 });
    for (const signer of result.signers) {
      if (signer.tag !== "External" || signer.values[0] !== VERIFIER) continue;
      const data = new Uint8Array(signer.values[1]);
      if (Buffer.from(data.subarray(65)).equals(Buffer.from(credentialId))) return data.slice(0, 65);
    }
  } catch (error) {
    console.error("Could not read the account's key", error);
  }
  return null;
}
