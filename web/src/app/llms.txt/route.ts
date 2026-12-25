import config from "@/config/testnet.json";
import { openOrders } from "@/server/queries";

export const dynamic = "force-dynamic";
const site = process.env.NEXT_PUBLIC_SITE_URL!;
export async function GET() {
  const { list } = await openOrders("", 50);
  return new Response(`# Kachee

> Fans join one big order from Korea or Japan and split the shipping. The organiser locks a deposit before getting anyone's money, and fans are paid from it if the organiser disappears.

This is a test version. It runs on Stellar testnet with test money and sample exchange rates. The contracts are not audited.

## Pages
- [Home](${site}/): how an order works
- [Orders](${site}/orders): open now, coming up and wanted
- [Start an order](${site}/start): for organisers

## Open orders
${list.map((o) => `- [${o.title}](${site}/orders/${o.id}): from ${o.city}, $${o.total!.toFixed(2)}, ${o.left} of ${o.of} places left`).join("\n")}

## Contract
- fan-orders: ${config.fanOrders}
- Source code: https://github.com/pgreyy/kachee
`, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
