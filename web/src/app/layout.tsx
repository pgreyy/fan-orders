import type { Metadata, Viewport } from "next";
import { Figtree, Gabarito } from "next/font/google";
import type { ReactNode } from "react";
import { SessionProvider } from "@/client/session";
import { getCurrency, viewer } from "@/server/queries";
import { Header } from "@/ui/Header";
import "@/styles/design.css";
import "@/styles/pages.css";

const gabarito = Gabarito({ subsets: ["latin", "latin-ext"], weight: ["600", "700", "800"], variable: "--gabarito", display: "swap" });
const figtree = Figtree({ subsets: ["latin", "latin-ext"], weight: ["400", "600", "700"], variable: "--figtree", display: "swap" });

const description = "Kachee is where fans join one big order and split the shipping. A fellow fan does the buying, and puts down a deposit that pays you back if they disappear.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Kachee: order from Korea and Japan, together", template: "%s | Kachee" },
  description,
  openGraph: { siteName: "Kachee", type: "website", locale: "en", description },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#B4D5F7" };

/** Puts the remembered mode on before anything is drawn. */
const MODE = "try{document.documentElement.dataset.mode=localStorage.getItem('kachee-mode')==='dark'?'dark':'light'}catch{document.documentElement.dataset.mode='light'}";

export default async function Layout({ children }: { children: ReactNode }) {
  const [person, currency] = await Promise.all([viewer(), getCurrency()]);
  const me = person && { address: person.address, name: person.name, look: person.look };
  return (
    <html lang="en" className={`${gabarito.variable} ${figtree.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: MODE }} /></head>
      <body>
        <SessionProvider person={me} chosen={currency}>
          <Header />
          {children}
          <div id="note" role="status" />
        </SessionProvider>
      </body>
    </html>
  );
}
