"use client";
import { useEffect } from "react";
/** Marks the news as read once it is on the screen. */
export function SeenNews() {
  useEffect(() => { fetch("/api/news", { method: "POST" }).catch(() => {}); }, []);
  return null;
}
