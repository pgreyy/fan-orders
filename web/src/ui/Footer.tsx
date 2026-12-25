import Link from "next/link";
import config from "../config/testnet.json";
import { FooterFans } from "./FooterFans";

export const CONTRACT_LINK = `https://stellar.expert/explorer/testnet/contract/${config.fanOrders}`;

export const Footer = () => (
  <footer>
    <div className="foot-top">
      <div className="foot-run">
        <h2>Already buying for your friends? Run the order here.</h2>
        <p>You set the item, the price and your fee. Your deposit comes back once the parcels have arrived.</p>
        <Link className="btn red" href="/start">Run an order</Link>
      </div>
      <nav className="foot-links" aria-label="Footer">
        <div><h3>Orders</h3><Link href="/orders">Browse orders</Link><Link href="/orders?tab=want">Ask for an item</Link><Link href="/me">My orders</Link></div>
        <div><h3>Learn</h3><a href="/#story">How it works</a><a href="/#questions">Questions</a></div>
        <div><h3>Check it yourself</h3><a href={CONTRACT_LINK}>Live contract</a><a href="https://github.com/pgreyy/kachee">Source code</a></div>
      </nav>
    </div>
    <FooterFans />
    <p className="foot-line">Test version on Stellar testnet</p>
  </footer>
);
