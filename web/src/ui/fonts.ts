import { Figtree, Gabarito } from "next/font/google";

const gabarito = Gabarito({ subsets: ["latin", "latin-ext"], weight: ["600", "700", "800"], variable: "--gabarito", display: "swap" });
const figtree = Figtree({ subsets: ["latin", "latin-ext"], weight: ["400", "600", "700"], variable: "--figtree", display: "swap" });

export const fonts = `${gabarito.variable} ${figtree.variable}`;
