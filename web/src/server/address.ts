import "server-only";
import { sql } from "./db";
import { text } from "./limits";
import { seal, unseal } from "./seal";

export interface Saved { name: string; address: string }
const owner = (person: string) => `account|${person}`;

/** Only call this with the account from `signedIn`. */
export async function savedAddress(person: string): Promise<Saved | null> {
  const [row] = await sql`select sealed from saved_addresses where person = ${person}`;
  if (!row) return null;
  try {
    const [name, ...rest] = unseal(row.sealed, owner(person)).split("\n");
    return { name, address: rest.join("\n") };
  } catch { return null; } // Can't be read, so they are asked again.
}

export async function saveAddress(person: string, body: { name?: unknown; address?: unknown }): Promise<Saved> {
  const saved = { name: text(body.name, 80).replace(/\n/g, " "), address: text(body.address, 400, 5) };
  await sql`insert into saved_addresses (person, sealed) values (${person}, ${seal(`${saved.name}\n${saved.address}`, owner(person))})
    on conflict (person) do update set sealed = excluded.sealed, updated_at = now()`;
  return saved;
}
export const deleteAddress = (person: string) => sql`delete from saved_addresses where person = ${person}`;
