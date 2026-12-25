import { useId } from "react";
import { flat, flatPhoto } from "./flat";

/** A flat stand. `photo` puts an uploaded picture on a clear stand, `empty` leaves the plate clear. */
export function Flat({ id = "parcel", photo, label = "", empty, className }: {
  id?: string | null; photo?: string | null; label?: string; empty?: boolean; className?: string;
}) {
  const key = `k${useId().replace(/\W/g, "")}`;
  return <span className={className ? `stand ${className}` : "stand"}
    dangerouslySetInnerHTML={{ __html: photo ? flatPhoto(photo, label, key) : flat(id ?? "parcel", label, key, empty) }} />;
}
