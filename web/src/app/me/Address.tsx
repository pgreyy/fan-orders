"use client";
import { useState } from "react";
import { api } from "@/client/api";
import { Do, Problem, useDoing } from "@/ui/Do";

/** The saved delivery address. It is only sent to the page after the person proved who they are. */
export function Address({ saved }: { saved: { name: string; address: string } | null }) {
  const on = useDoing(), [editing, setEditing] = useState(false);
  const [name, setName] = useState(""), [address, setAddress] = useState("");
  const edit = () => { setName(saved?.name ?? ""); setAddress(saved?.address ?? ""); setEditing(true); };
  if (!editing) return (
    <div className="panel">{saved ? <><p className="where"><b>{saved.name}</b>{"\n"}{saved.address}</p>
      <div className="two"><button type="button" className="linkbtn" onClick={edit}>Edit address</button>
        <Do on={on} className="linkbtn" work={() => api("/api/address", "DELETE")}>Delete address</Do></div>
      <p className="small">Orders you already joined keep the address you gave then.</p></>
      : <><p>No address saved yet.</p><button type="button" className="linkbtn" onClick={edit}>Add an address</button></>}
      <Problem on={on} /></div>
  );
  return (
    <div className="panel"><p>Use a made-up address. This is a test.</p>
      <label>Name<input className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <label>Address<textarea className="field" rows={3} maxLength={400} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" /></label>
      <Do on={on} disabled={!name.trim() || address.trim().length < 5} work={async () => { await api("/api/address", "PUT", { name, address }); setEditing(false); }}>Save address</Do>
      <Problem on={on} />
      <button type="button" className="linkbtn" onClick={() => setEditing(false)}>Not now</button></div>
  );
}
