"use client";
import { useId, useState } from "react";
import { Cancelled, uploadPhoto } from "../client/api";
import { Flat } from "./Flat";

export interface Photo { path: string; url: string; sha256: string }
/** Picks and uploads photos. Each one shows on a clear stand. */
export function PhotoField({ label, most = 1, photos, onChange, kind = "public", order }: {
  label: string; most?: number; photos: Photo[]; onChange(photos: Photo[]): void;
  kind?: "public" | "receipt" | "box" | "report"; order?: string;
}) {
  const id = useId(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const add = async (files: FileList | null) => {
    setError(""); setBusy(true);
    let next = photos;
    try {
      for (const file of [...(files ?? [])].slice(0, most - photos.length)) next = [...next, await uploadPhoto(file, kind, order)];
    } catch (e) { if (!(e instanceof Cancelled)) setError((e as Error).message); }
    onChange(next);
    setBusy(false);
  };
  return (
    <div className="photos">
      {photos.map((photo) => (
        <div key={photo.path}><Flat photo={photo.url} label="Your photo" />
          <button type="button" className="linkbtn" onClick={() => onChange(photos.filter((p) => p !== photo))}>Remove</button></div>
      ))}
      {photos.length < most && (
        <label className="btn quiet" htmlFor={id}>{busy ? <><i className="spin" aria-hidden="true" />Working on it</> : label}
          <input id={id} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple={most > 1} disabled={busy}
            onChange={(e) => { add(e.target.files); e.target.value = ""; }} /></label>
      )}
      <p className="problem" role="alert">{error}</p>
    </div>
  );
}
