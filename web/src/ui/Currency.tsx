"use client";
import { useSession } from "../client/session";
import { CURRENCIES, type Currency } from "./money";

export function CurrencySelect() {
  const { currency, setCurrency } = useSession();
  return (
    <label className="cur"><select aria-label="Show prices in" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
      {Object.entries(CURRENCIES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select></label>
  );
}
