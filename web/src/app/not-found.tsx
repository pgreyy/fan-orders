import Link from "next/link";
import { Flat } from "@/ui/Flat";
import { Footer } from "@/ui/Footer";

export default function NotFound() {
  return <main className="page"><div className="wide empty"><Flat id="parcel" empty /><h1>There&apos;s nothing here</h1><Link className="btn red" href="/orders">See what&apos;s open</Link></div><Footer /></main>;
}
