import { left } from "@/landing/cards";
import { loadOrder } from "@/server/order";
import { sharePicture } from "@/server/share";
import { placesLeft, quote, usd } from "@/ui/facts";
import { price } from "@/ui/money";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "An order on Kachee";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const order = await loadOrder((await params).id);
  if (!order) return sharePicture({ title: "Order from Korea and Japan, together", lines: [], art: ["bird"] });
  const total = quote(order.facts, order.items.map((_, i) => (i ? 0 : 1))).total, free = placesLeft(order.facts);
  return sharePicture({
    title: order.title, lines: [price(usd(total), "USD"), free ? left(free) : "Full"],
    art: [order.art ?? "parcel"], photo: order.art ? undefined : order.photos[0]?.replace("/api/photos/", ""),
  });
}
