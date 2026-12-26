import "server-only";
import { Address, Contract, Keypair, nativeToScVal } from "@stellar/stellar-sdk";
import { ControlKey, FanOrdersClient, Network } from "../../../client/src/index";
import config from "../config/testnet.json";
import { RATES, type Currency } from "../ui/money";

/** Things only the server signs. Every function here checks nothing: its callers do. */
export const net = new Network(config.rpcUrl, config.passphrase);
export const contract = new FanOrdersClient(net, config.fanOrders);
export const operator = () => Keypair.fromSecret(process.env.OPERATOR_SECRET!);
const attestor = () => new ControlKey(Buffer.from(process.env.ATTESTOR_KEY!, "hex")).for(config.attestor);

const FAUCET_DOLLARS = 500;
export async function giveTestMoney(to: string, currency: Currency) {
  const amount = BigInt(Math.round(FAUCET_DOLLARS * RATES[currency])) * 10_000_000n;
  await net.submit(Keypair.fromSecret(process.env.MINTER_SECRET!), [new Contract(config.tokens[currency]).call(
    "mint_many", nativeToScVal([new Address(to)]), nativeToScVal(amount, { type: "i128" }))], "mint");
}
export const passIdCheck = async (organiser: string) =>
  contract.send(operator(), "set_id_flag", { organiser, valid_until: BigInt(await net.now()) + 365n * 86_400n }, attestor());
export const confirmBox = (id: string) => contract.send(operator(), "confirm_box", { order_id: BigInt(id) }, attestor());
/** Anyone may do this once every parcel is settled. It can only pay the owners of the deposit. */
export const finishOrder = (id: string) => contract.send(operator(), "close_order", { order_id: BigInt(id) });
