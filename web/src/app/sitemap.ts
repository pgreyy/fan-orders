import type { MetadataRoute } from "next";
import { sql } from "@/server/db";

export const dynamic = "force-dynamic";
const site = process.env.NEXT_PUBLIC_SITE_URL!;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await sql`select id, organiser from orders where not hidden order by id desc limit 5000`;
  return [
    ...["", "/orders", "/start"].map((path) => ({ url: site + path })),
    ...rows.map((row) => ({ url: `${site}/orders/${row.id}` })),
    ...[...new Set(rows.map((row) => row.organiser))].map((address) => ({ url: `${site}/u/${address}` })),
  ];
}
