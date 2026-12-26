import config from "../config/testnet.json";

export const CURRENCIES = {
  USD: "US dollars", NGN: "Nigerian naira", EUR: "Euros", GBP: "British pounds",
  PHP: "Philippine pesos", BRL: "Brazilian reais", KRW: "Korean won", JPY: "Japanese yen",
} as const;
export type Currency = keyof typeof CURRENCIES;
export const SYMBOLS: Record<Currency, string> = { USD: "$", NGN: "₦", EUR: "€", GBP: "£", PHP: "₱", BRL: "R$", KRW: "₩", JPY: "¥" };
export const RATES: Record<Currency, number> = config.rates;
/** The word after "Change to". */
export const MONEY_WORD: Record<Currency, string> = {
  USD: "dollars", NGN: "naira", EUR: "euros", GBP: "pounds", PHP: "pesos", BRL: "reais", KRW: "won", JPY: "yen",
};
export const isCurrency = (code: unknown): code is Currency => typeof code === "string" && code in CURRENCIES;

/** Won and yen have no smaller unit. */
const WHOLE = new Set<Currency>(["KRW", "JPY"]);
const format = (amount: number, code: Currency) => new Intl.NumberFormat("en", {
  style: "currency", currency: code, currencyDisplay: "narrowSymbol",
  maximumFractionDigits: WHOLE.has(code) || code === "NGN" || code === "PHP" ? 0 : 2,
}).format(amount);

/** Dollars shown in the chosen currency. */
export const price = (dollars: number, code: Currency) => format(dollars * RATES[code], code);
/** An amount that already is in that currency. */
export const plain = format;
/** An amount on the chain, in ten-millionths, down to the last digit. Won and yen are whole: rounded up when paying, down when getting. */
export const exact = (amount: bigint, code: Currency, paying = true) => new Intl.NumberFormat("en", {
  style: "currency", currency: code, currencyDisplay: "narrowSymbol", maximumFractionDigits: WHOLE.has(code) ? 0 : 7,
  minimumFractionDigits: !WHOLE.has(code) && amount % 10_000_000n ? 2 : 0,
}).format(WHOLE.has(code) ? Math[paying ? "ceil" : "floor"](Number(amount) / 1e7) : Number(amount) / 1e7);
/** Whole dollars without cents: "$640". */
export const round = (dollars: number, code: Currency) => {
  const text = price(dollars, code);
  return text.replace(/\.00$/, "");
};

const EURO = new Set("AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES BG".split(" "));
const BY_LANGUAGE: Record<string, Currency> = {
  yo: "NGN", ig: "NGN", ha: "NGN", ko: "KRW", ja: "JPY", tl: "PHP", fil: "PHP", ceb: "PHP",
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
    if (region === "KR") return "KRW";
    if (region === "JP") return "JPY";
    if (region && EURO.has(region)) return "EUR";
    if (!region && BY_LANGUAGE[language.toLowerCase()]) return BY_LANGUAGE[language.toLowerCase()];
  }
  return "USD";
}

/** What someone holds in the picked currency and in dollars, in ten-millionths. */
export interface Purse { code: Currency; own: number; dollars: number }
/** True when the picked currency can't cover a price in dollars but their dollars can. */
export const usesDollars = (purse: Purse | null, dollars: number, code: Currency) =>
  !!purse && code !== "USD" && purse.code === code && purse.own < Math.ceil(dollars * RATES[code] - 0.001) && purse.dollars >= dollars;
export const dollarsNote = (code: Currency) => `You don't have enough ${MONEY_WORD[code]}, so this uses your dollars.`;
export const payDollars = (dollars: number) => `Pay ${price(dollars / 1e7, "USD")} from your dollars`;
/** The least that comes back, next to a price in the same currency. It arrives in dollars, so other currencies say "about". */
export const atLeast = (dollars: number, total: number, name: string, code: Currency) => dollars >= total ? `Everything back if ${name} vanishes` : `At least ${code === "USD" ? "" : "about "}${price(dollars, code)} back`;
/** Dollars on the chain in another currency, rounded down like the exchange does. */
export const inCurrency = (dollars: bigint, code: Currency) => (dollars * BigInt(Math.round(RATES[code] * 1e7))) / 10_000_000n;
/** Money that arrives, never shown as more than it is. */
export const arrives = (amount: number, code: Currency) => {
  const step = WHOLE.has(code) ? 1e7 : 1e5;
  return new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol", maximumFractionDigits: WHOLE.has(code) ? 0 : 2 })
    .format((Math.floor(amount / step) * step) / 1e7);
};
