// Money is always whole paise (₹1 = 100 paise) or whole cents ($1 = 100 cents), so sums never pick up decimal errors.
// Each payment is saved in the currency it was made in and is never rewritten. Only what is shown gets converted.

export type Currency = 'inr' | 'usd';
export const SYMBOLS: Record<Currency, string> = { inr: '₹', usd: '$' };

/** Rupees for one dollar, until she types her own. From frankfurter.dev (European Central Bank rates) on RATE_DATE. */
export const USUAL_RATE = 92.8;
export const RATE_DATE = '2026-12-22';
export const isRate = (rate: unknown): rate is number => typeof rate === 'number' && rate >= 10 && rate <= 1000;

let shown: Currency = 'inr';
let rate = USUAL_RATE;

/** Called whenever her choice in Settings changes. */
export function showMoneyIn(currency: Currency, rupeesPerDollar: number) {
  shown = currency;
  rate = rupeesPerDollar;
}

/** What a payment is worth in the currency being shown. Use this for anything shown or added up. */
export function worth({ amountPaise, currency = 'inr' }: { amountPaise: number; currency?: Currency }): number {
  if (currency === shown) return amountPaise;
  return Math.round(shown === 'inr' ? amountPaise * rate : amountPaise / rate);
}

const formats = {
  inr: new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }),
  usd: new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }),
};

/** 12345600 -> "₹1,23,456" or "$123,456". Paise and cents are shown only when there are some. */
export function formatPaise(paise: number, currency: Currency = shown): string {
  const abs = Math.abs(paise);
  const rupees = formats[currency].format(Math.floor(abs / 100));
  const rest = abs % 100;
  const sign = paise < 0 ? '−' : '';
  return `${sign}${SYMBOLS[currency]}${rupees}${rest ? '.' + String(rest).padStart(2, '0') : ''}`;
}

/** Short form for graphs: ₹899, ₹1.3K, ₹28K, ₹1.2L, ₹3Cr, or $1.3K, $1.2M. */
export function formatShort(paise: number): string {
  const rupees = Math.round(Math.abs(paise) / 100);
  const sign = paise < 0 ? '−' : '';
  const short = (n: number) => String(n < 9.95 ? Math.round(n * 10) / 10 : Math.round(n));
  if (shown === 'usd') {
    if (rupees < 1000) return `${sign}$${rupees}`;
    if (rupees < 999_500) return `${sign}$${short(rupees / 1000)}K`;
    return `${sign}$${short(rupees / 1_000_000)}M`;
  }
  if (rupees < 1000) return `${sign}₹${rupees}`;
  if (rupees < 99_500) return `${sign}₹${short(rupees / 1000)}K`;
  if (rupees < 99_50_000) return `${sign}₹${short(rupees / 1_00_000)}L`;
  return `${sign}₹${short(rupees / 1_00_00_000)}Cr`;
}

/** "1,23,456.5" -> 12345650. Returns null when the text is not a clear amount above zero. */
export function parseAmount(text: string): number | null {
  const match = /^[₹$]?\s*(\d[\d,]*)(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match) return null;
  const rupees = match[1].replace(/,/g, '');
  if (rupees.length > 9) return null;
  const paise = Number(rupees) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise > 0 ? paise : null;
}

/** Plain text for putting an amount back in the form: 12350 -> "123.50". */
export function paiseToInput(paise: number): string {
  const rest = paise % 100;
  return `${Math.floor(paise / 100)}${rest ? '.' + String(rest).padStart(2, '0') : ''}`;
}
