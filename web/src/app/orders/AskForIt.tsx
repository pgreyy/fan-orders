"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api } from "@/client/api";
import { useSession } from "@/client/session";
import { Do, Problem, useDoing } from "@/ui/Do";
import { PhotoField, type Photo } from "@/ui/PhotoField";

/** Opens the small form for something nobody runs yet. */
export function AskForIt({ title = "" }: { title?: string }) {
  const { me, say } = useSession(), router = useRouter(), on = useDoing(), box = useRef<HTMLDialogElement>(null);
  const [what, setWhat] = useState(title), [city, setCity] = useState(""), [photos, setPhotos] = useState<Photo[]>([]);
  const open = () => {
    if (me) return box.current?.showModal();
    sessionStorage.setItem("kachee-back", location.pathname + location.search);
    location.href = "/#start";
  };
  return (
    <>
      <button type="button" className="btn red" onClick={open}>Ask for it</button>
      <dialog ref={box} className="card" aria-label="Ask for it">
        <h2>Something missing?</h2>
        <label>What is it?<input className="field" maxLength={60} value={what} onChange={(e) => setWhat(e.target.value)} /></label>
        <label>City or country<input className="field" maxLength={40} value={city} onChange={(e) => setCity(e.target.value)} /></label>
        <PhotoField label="Add a photo (optional)" photos={photos} onChange={setPhotos} />
        <Do on={on} disabled={!what.trim() || !city.trim()} work={async () => {
          await api("/api/wanted", "POST", { title: what, city, photo: photos[0]?.path });
          box.current?.close();
          setWhat(""); setCity(""); setPhotos([]);
          say("We'll tell you when someone runs it.");
          router.push("/orders?tab=want");
        }}>Ask for it</Do>
        <Problem on={on} />
        <button type="button" className="linkbtn" onClick={() => box.current?.close()}>Not now</button>
      </dialog>
    </>
  );
}
