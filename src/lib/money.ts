// Money is always whole paise (₹1 = 100 paise), so sums never pick up decimal errors.

const rupeeFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** 12345600 -> "₹1,23,456". Paise are shown only when there are some. */
export function formatPaise(paise: number): string {
  const abs = Math.abs(paise);
  const rupees = rupeeFormat.format(Math.floor(abs / 100));
  const rest = abs % 100;
  const sign = paise < 0 ? '−' : '';
  return `${sign}₹${rupees}${rest ? '.' + String(rest).padStart(2, '0') : ''}`;
}

/** Short form for graphs: ₹899, ₹1.3K, ₹28K, ₹1.2L, ₹3Cr. */
export function formatShort(paise: number): string {
  const rupees = Math.round(Math.abs(paise) / 100);
  const sign = paise < 0 ? '−' : '';
  const short = (n: number) => String(n < 9.95 ? Math.round(n * 10) / 10 : Math.round(n));
  if (rupees < 1000) return `${sign}₹${rupees}`;
  if (rupees < 99_500) return `${sign}₹${short(rupees / 1000)}K`;
  if (rupees < 99_50_000) return `${sign}₹${short(rupees / 1_00_000)}L`;
  return `${sign}₹${short(rupees / 1_00_00_000)}Cr`;
}

/** "1,23,456.5" -> 12345650. Returns null when the text is not a clear amount above zero. */
export function parseAmount(text: string): number | null {
  const match = /^₹?\s*(\d[\d,]*)(?:\.(\d{0,2}))?$/.exec(text.trim());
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
