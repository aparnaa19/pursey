import type { TransactionKind } from '../db';

const NOT_A_NAME =
  /^(upi|imps|neft|rtgs|ach|nach|pos|ecom|dr|cr|d|c|p2m|p2a|p2p|by|to|from|transfer|payment|paid|pay|mob|mmt|inb|vps|vin|debit|credit|card|purchase|bil|onl|txn|ref|no|na|collect|request|sent|using|self)$/i;
const BANK = /^(hdfc|icici|sbi|sbin|axis|kotak|kkbk|kvb|kvbl|yes|yesb|idfc|idfb|utib|barb|punb|cnrb|ubin|indb|fdrl|bank|paytm payments bank|[a-z ]* bank( ltd)?)$/i;

/** Lower case, only letters and digits, with a space at each end: "Jewel-Osco #12" -> " jewel osco 12 ". */
export const spaced = (text: string) =>
  ` ${text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

const STATES =
  'al|ak|az|ar|ca|co|ct|de|dc|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy';
/** "… Chicago IL" or "… New York NY" at the end of a card purchase. */
const CITY = new RegExp(`(?<=\\S)\\s+(?:(?:new|san|los|las|st|saint|fort|el|santa|north|south|east|west)\\s+)?[a-z.]+\\s+(?:${STATES})$`, 'i');

/** Card purchases put the shop before or after words like "Mobile Purchase". */
function shopFrom(text: string): string {
  const m = /^(.*?)\s*\b(?:(?:mobile|debit|credit|card|checkcard|pos|recurring|online|contactless|pin|visa)\s+)*purchase\b(?:\s+with\s+pin)?\s*(.*)$/i.exec(text);
  const shop = m ? (/[a-z]{2}/i.test(m[1]) ? m[1] : m[2]) : text;
  const words = shop.replace(/\s+card \d{4}\b.*$/i, '').split(' ');
  // A branch number ends the name: "Jewel-Osco 3443 Chicago IL".
  const branch = words.findIndex((w, i) => i > 0 && /^(#|[a-z]-?)?\d{3,}$/i.test(w) && /[a-z]{2}/i.test(words.slice(0, i).join('')));
  if (!m) return words.join(' ');
  return branch > 0 ? words.slice(0, branch).join(' ') : words.join(' ').trim().replace(CITY, '');
}

/** Pulls the shop or person out of a bank's description: "UPI/4123…/DR/SWIGGY/HDFC/…" -> "Swiggy". */
export function payeeFrom(description: string): string {
  const zelle = /^zelle payment (?:from|to) (.+)$/i.exec(description);
  const text = shopFrom(
    (zelle ? zelle[1] : description).replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ').replace(/\s+/g, ' ').trim(),
  );
  // Indian transfers pack the details between slashes or dashes. Shop names like Jewel-Osco have dashes too.
  const coded = /^(upi|imps|neft|rtgs|ach|nach|mmt|vps|vin|bil|inb)\b/i.test(text);
  const parts = coded ? text.split(/\s*[/-]\s*/) : text.split(/\s*\/\s*/);
  const name = parts
    .map((part) =>
      part
        .split(' ')
        // Long codes, card numbers and dates are not part of a name.
        .filter((w) => !(/\d/.test(w) && (w.length >= 5 || /[/:]/.test(w))) && !/^x{3,}/i.test(w))
        .join(' ')
        .trim(),
    )
    .find(
      (part) =>
        /[a-z]{2}/i.test(part) && !part.includes('@') && !BANK.test(part) && !part.split(' ').every((w) => NOT_A_NAME.test(w)),
    );
  if (!name) return description.trim() || 'Unknown';
  const clean = name
    .split(' ')
    .filter((w, i, all) => !(NOT_A_NAME.test(w) && all.slice(0, i).every((before) => NOT_A_NAME.test(before))))
    .join(' ');
  return easyToRead(clean);
}

const easyToRead = (name: string) =>
  name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s\-(.&])[a-z]/g, (c) => c.toUpperCase()) : name;

/** Google Pay prints just the name: "SOME SHOP PRIVATE LIMITED" -> "Some Shop". */
export const gpayName = (name: string) =>
  easyToRead(name.replace(/\s+/g, ' ').trim().replace(/(?<=\S)[ ,]+(?:(?:private|pvt)\.? )?(?:limited|ltd|llp)\.?$/i, ''));

/** Only clear wording counts. Everything else stays ordinary spending or money credited. */
export function kindFrom(description: string, direction: 'in' | 'out', isCard: boolean): TransactionKind {
  const has = (pattern: RegExp) => pattern.test(description);
  if (direction === 'in') {
    if (has(/\bcash ?back\b/i)) return 'cashback';
    if (has(/\brefund|\breversal\b|\breversed\b/i)) return 'refund';
    // On a card statement money in is either the bill being paid or a shop giving money back.
    if (isCard) return has(/payment|received|thank you|autopay|neft|imps|upi/i) ? 'not_spending' : 'refund';
    return 'credit';
  }
  if (has(/\batm\b|\batw\b|\bnwd\b|cash (withdrawal|wdl)/i)) return 'atm';
  if (has(/credit card (bill|payment|pmt)|\bcc (bill|payment)\b|\bbillpay cc\b/i)) return 'not_spending';
  if (has(/own account|self transfer|\bsip\b|mutual fund|fixed deposit|\bfd (booking|opening)\b/i)) return 'not_spending';
  return 'spend';
}
