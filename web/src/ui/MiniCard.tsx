import Link from "next/link";
import type { ReactNode } from "react";
import type { Listed } from "../landing/cards";
import { Flat } from "./Flat";

/** A whole order as one link: its stand, its title and one line. */
export const MiniCard = ({ o, line, bad, href = `/orders/${o.id}` }: { o: Pick<Listed, "id" | "title" | "art" | "photo">; line: ReactNode; bad?: boolean; href?: string }) => (
  <Link className="o mini-card" href={href}><Flat id={o.art} photo={o.photo} /><span><h3>{o.title}</h3><p className={bad ? "bad" : ""}>{line}</p></span></Link>
);
