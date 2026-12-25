"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** The time in seconds. Also reads the page again every 20 seconds while someone is looking at it. */
export function useNow(serverNow: number): number {
  const router = useRouter(), [now, setNow] = useState(serverNow);
  useEffect(() => {
    const clock = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 5_000);
    const page = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 20_000);
    return () => { clearInterval(clock); clearInterval(page); };
  }, [router]);
  return now;
}
