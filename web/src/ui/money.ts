import config from "../config/testnet.json";

export const CURRENCIES = {
  USD: "US dollars", NGN: "Nigerian naira", EUR: "Euros", GBP: "British pounds",
  PHP: "Philippine pesos", BRL: "Brazilian reais",
} as const;
export type Currency = keyof typeof CURRENCIES;
export const SYMBOLS: Record<Currency, string> = { USD: "$", NGN: "₦", EUR: "€", GBP: "£", PHP: "₱", BRL: "R$" };
export const RATES: Record<Currency, number> = config.rates;
/** The word after "Change to". */
export const MONEY_WORD: Record<Currency, string> = {
  USD: "dollars", NGN: "naira", EUR: "euros", GBP: "pounds", PHP: "pesos", BRL: "reais",
};
export const isCurrency = (code: unknown): code is Currency => typeof code === "string" && code in CURRENCIES;

const format = (amount: number, code: Currency) => new Intl.NumberFormat("en", {
  style: "currency", currency: code, currencyDisplay: "narrowSymbol",
  maximumFractionDigits: code === "NGN" || code === "PHP" ? 0 : 2,
}).format(amount);

/** Dollars shown in the chosen currency. */
export const price = (dollars: number, code: Currency) => format(dollars * RATES[code], code);
/** An amount that already is in that currency. */
export const plain = format;
/** Whole dollars without cents: "$640". */
export const round = (dollars: number, code: Currency) => {
  const text = price(dollars, code);
  return text.replace(/\.00$/, "");
};

const EURO = new Set("AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES BG".split(" "));
const BY_LANGUAGE: Record<string, Currency> = {
  yo: "NGN", ig: "NGN", ha: "NGN", tl: "PHP", fil: "PHP", ceb: "PHP",
  de: "EUR", fr: "EUR", it: "EUR", nl: "EUR", fi: "EUR", el: "EUR", ga: "EUR", sk: "EUR", sl: "EUR",
};
/** A first guess from the browser's languages, for example "en-NG,en;q=0.9". */
export function guessCurrency(languages: string): Currency {
  for (const entry of languages.split(",")) {
    const [language, ...rest] = entry.split(";")[0].trim().split("-");
    const region = rest.at(-1)?.toUpperCase();
    if (region === "NG") return "NGN";
    if (region === "GB") return "GBP";
    if (region === "PH") return "PHP";
    if (region === "BR") return "BRL";
    if (region && EURO.has(region)) return "EUR";
    if (!region && BY_LANGUAGE[language.toLowerCase()]) return BY_LANGUAGE[language.toLowerCase()];
  }
  return "USD";
}
