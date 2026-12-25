"use client";
import { useState } from "react";
import { api } from "@/client/api";
import { useSession } from "@/client/session";
import { Do, Problem, useDoing } from "@/ui/Do";

export function AskQuestion({ id, own, name }: { id: string; own: boolean; name: string }) {
  const { me } = useSession(), on = useDoing(), [text, setText] = useState("");
  if (own) return null;
  if (!me) return <p>Sign up to ask {name} something.</p>;
  return (
    <div className="ask-form">
      <label>Ask {name}<textarea className="field" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <Do on={on} className="btn quiet" disabled={!text.trim()} work={async () => {
        await api(`/api/orders/${id}/posts`, "POST", { kind: "question", body: text });
        setText("");
      }}>Ask</Do>
      <Problem on={on} />
    </div>
  );
}
