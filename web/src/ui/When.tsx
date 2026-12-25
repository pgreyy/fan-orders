"use client";
import { useEffect, useState } from "react";
import { day, moment } from "./when";

/** A date. When it is near, the hour in the visitor's own time. */
export function When({ at }: { at: number }) {
  const [text, setText] = useState(day(at));
  useEffect(() => setText(moment(at, Date.now() / 1000)), [at]);
  return <time dateTime={new Date(at * 1000).toISOString()}>{text}</time>;
}
