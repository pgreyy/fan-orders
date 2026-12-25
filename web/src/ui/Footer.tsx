import Link from "next/link";
import config from "../config/testnet.json";
import { Flat } from "./Flat";
import { Logo } from "./Logo";

const ROW = [24, 1, 2, 5, 27, 9, 15, 8, 25, 20, 30, 3, 6, 13, 34, 17];
export const CONTRACT_LINK = `https://stellar.expert/explorer/testnet/contract/${config.fanOrders}`;

export const Footer = () => (
  <footer>
    <div id="row" aria-hidden="true">{ROW.map((i) => <Flat key={i} id={`f${i}`} />)}</div>
    <div className="run"><h2>Already buying for your friends? Run the order here.</h2><div><p>You set the item, the price and your fee. Your deposit comes back once the parcels have arrived.</p><Link className="btn red" href="/start">Start an order</Link></div></div>
    <nav className="links" aria-label="More"><span className="logo"><Logo back="#0E1B4A" body="#fff" />Kachee</span><Link href="/orders">Orders</Link><a href="/#story">Mina&apos;s story</a><a href="/#questions">Ask Mina</a><a href={CONTRACT_LINK}>Live contract</a><a href="https://github.com/pgreyy/kachee">Source code</a></nav>
    <p className="fine">Exchange rates are samples from 25 December 2026. The contract runs on Stellar&apos;s test network with test money.</p>
  </footer>
);
