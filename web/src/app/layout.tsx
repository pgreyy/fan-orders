import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SessionProvider } from "@/client/session";
import { getCurrency, viewer } from "@/server/queries";
import { Header } from "@/ui/Header";
import { fonts } from "@/ui/fonts";
import "@/styles/design.css";
import "@/styles/pages.css";

const description = "Kachee is where fans join one big order and split the shipping. A fellow fan does the buying, and puts down a deposit that pays you back if they disappear.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Kachee: order from Korea and Japan, together", template: "%s | Kachee" },
  description,
  icons: { icon: [
    { url: "/icon.svg", type: "image/svg+xml", media: "(prefers-color-scheme: light)" },
    { url: "/icon-dark.svg", type: "image/svg+xml", media: "(prefers-color-scheme: dark)" },
  ], apple: "/apple-icon.png" },
  openGraph: { siteName: "Kachee", type: "website", locale: "en", description },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#B4D5F7" };

/** Puts the remembered mode on before anything is drawn. */
const MODE = "try{document.documentElement.dataset.mode=localStorage.getItem('kachee-mode')==='dark'?'dark':'light'}catch{document.documentElement.dataset.mode='light'}"
  // The browser's own bar: a first meta tag wins over the light one below it.
  + ";(d=>{if(d.documentElement.dataset.mode==='dark'){const m=d.createElement('meta');m.name='theme-color';m.id='bar';m.content='#13214D';d.head.prepend(m)}})(document)";

/** Tells taps and clicks from keys, so the focus ring only shows for people who use a keyboard. The empty touch listener lets iPhones show the pressed style. */
const TAP = ";(d=>{addEventListener('pointerdown',()=>{d.dataset.tap=''},true);addEventListener('keydown',e=>{if(/^(Tab|Arrow|Escape)/.test(e.key))delete d.dataset.tap},true);addEventListener('touchstart',()=>{},{passive:true})})(document.documentElement)";

export default async function Layout({ children }: { children: ReactNode }) {
  const [person, currency] = await Promise.all([viewer(), getCurrency()]);
  const me = person && { address: person.address, name: person.name, look: person.look };
  return (
    <html lang="en" className={fonts} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: MODE + TAP }} /></head>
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
