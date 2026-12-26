"use client";
import { useEffect, useState } from "react";
import { useSession } from "../client/session";
import { CURRENCIES, SYMBOLS, type Currency } from "./money";

/** On phones the closed box shows only the symbol, and the open list has it in front of the names. */
export function CurrencySelect({ id, label = "Currency", value, onPick }: { id?: string; label?: string; value?: Currency; onPick?: (code: Currency) => void }) {
  const session = useSession(), currency = value ?? session.currency, setCurrency = onPick ?? session.setCurrency;
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const small = matchMedia("(max-width: 767px)"), look = () => setPhone(small.matches);
    look();
    small.addEventListener("change", look);
    return () => small.removeEventListener("change", look);
  }, []);
  return (
    <label className="cur"><span className="sym" aria-hidden="true">{SYMBOLS[currency]}</span>
      <select id={id} aria-label={label} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
        {(Object.entries(CURRENCIES) as [Currency, string][]).map(([code, name]) =>
          <option key={code} value={code}>{phone ? `${SYMBOLS[code]} ${name}` : name}</option>)}
      </select></label>
  );
}
