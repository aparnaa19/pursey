import type { Category, PayeeRule, Transaction } from '../db';
import { spaced } from './payee';

const BRANDS: Record<string, string> = {
  food: `swiggy, zomato, eatclub, eatsure, faasos, behrouz, dominos, pizza hut, kfc, mcdonalds, burger king, subway,
    starbucks, cafe coffee day, chaayos, third wave coffee, blue tokai, barbeque nation, haldirams, saravana bhavan, a2b,
    adyar ananda bhavan, wow momo, naturals ice cream, baskin robbins, theobroma, krispy kreme, dunkin, uber eats, doordash,
    grubhub, chipotle, taco bell, panda express, wendys, chick fil a, tim hortons, popeyes, panera`,
  groceries: `dmart, d mart, avenue supermarts, bigbasket, big basket, blinkit, grofers, zepto, instamart, swiggy instamart,
    jiomart, reliance fresh, reliance smart, spencers, natures basket, licious, country delight, milkbasket, ratnadeep,
    nilgiris, kpn fresh, pazhamudir, more retail, more supermarket, heritage fresh, amazon fresh, flipkart minutes, jewel osco, metro market, whole foods,
    trader joes, aldi, kroger, safeway, costco, sams club, walmart, wal mart, marianos, patel brothers, instacart, publix,
    h e b, food 4 less, petes fresh market`,
  beauty: `nykaa, purplle, sugar cosmetics, mamaearth, minimalist, lakme, vlcc, naturals salon, green trends, tira beauty,
    the body shop, forest essentials, kama ayurveda, urban company, sephora, ulta, bath body works`,
  clothes: `myntra, ajio, max fashion, pantaloons, westside, zudio, lifestyle stores, shoppers stop, h m, zara, uniqlo,
    fabindia, biba, libas, bata, metro shoes, pothys, chennai silks, nalli, rmkv, saravana selvarathnam, trends, savana,
    snitch, old navy, tj maxx, marshalls, ross dress for less, nordstrom, forever 21, nike, adidas`,
  // Including shops that sell almost anything.
  shopping: `amazon, amzn, flipkart, meesho, snapdeal, tata cliq, croma, reliance digital, vijay sales, miniso, etsy, ebay, best buy, temu`,
  travel: `uber, ola, olacabs, ola cabs, rapido, namma yatri, irctc, redbus, makemytrip, goibibo, cleartrip, ixigo,
    easemytrip, yatra, indigo, interglobe aviation, air india, akasa air, spicejet, oyo, indian oil, indianoil, iocl, hpcl,
    bharat petroleum, bpcl, fastag, chennai metro, namma metro, delhi metro, dmrc, bmtc, ksrtc, tnstc, lyft, amtrak,
    greyhound, ventra, cta, shell oil, exxon, chevron, airbnb, united airlines, delta air`,
  bills: `airtel, jio, reliance jio, vodafone, vi prepaid, bsnl, act fibernet, hathway, tata play, dish tv, tangedco, tneb,
    bescom, bses, tata power, adani electricity, mahadiscom, msedcl, indane, hp gas, bharat gas, comed, comcast, xfinity,
    t mobile, tmobile, verizon, mint mobile`,
  health: `apollo pharmacy, apollo hospitals, medplus, netmeds, pharmeasy, tata 1mg, 1mg, practo, cult fit, cultfit,
    dr lal pathlabs, thyrocare, walgreens, cvs, cvs pharmacy`,
  home: `ikea, pepperfry, urban ladder, home centre, nobroker, homelane, asian paints, home depot, lowes`,
  entertainment: `bookmyshow, pvr, inox, cinepolis, netflix, hotstar, jiohotstar, sonyliv, zee5, spotify, gaana, youtube premium,
    amazon prime, prime video, steam games, playstation, amc theatres, hulu, disney plus`,
  gifts: `ferns n petals, fnp, igp, archies, floweraura, winni`,
};

const WORDS: Record<string, string> = {
  food: `restaurant, restaurants, cafe, bakery, bakers, bakes, biryani, biriyani, dhaba, tiffin, tiffins, sweets, juice, pizza,
    pizzeria, coffee, tea stall, ice cream, caterers, canteen, food court, grill, diner`,
  groceries: `supermarket, super market, hypermarket, grocery, groceries, grocers, kirana, provision, provisions, vegetable,
    vegetables, fruits, fresh market, milk, dairy`,
  beauty: `salon, saloon, parlour, parlor, beauty, cosmetics, skincare, spa`,
  clothes: `boutique, textile, textiles, garments, sarees, silks, tailor, tailors, footwear, fashions, readymades, apparel`,
  shopping: `electronics, stationery, stationers, book store, bookstore, department store, departmental store`,
  travel: `petrol, petroleum, fuel, fuels, fuel station, filling station, travels, cabs, taxi, parking, toll, toll plaza, metro rail,
    railway, railways, airlines, flights`,
  bills: `electricity, recharge, broadband, water board, postpaid, prepaid`,
  health: `medical, medicals, pharmacy, pharma, chemist, chemists, druggist, hospital, hospitals, clinic, dental, diagnostics,
    diagnostic, opticals, opticians, nursing home`,
  home: `rent, furniture, furnishings, hardware, electricals, housekeeping`,
  entertainment: `cinema, cinemas, theatre, theatres, multiplex`,
  gifts: `gifts, gift shop, florist, florists, flowers, toys`,
};

type Entry = [phrase: string, categoryId: string];
/** Longer names first, so "Uber Eats" is food and "Uber" is travel. */
const entries = (lists: Record<string, string>): Entry[] =>
  Object.entries(lists)
    .flatMap(([id, list]) => list.split(',').map((p): Entry => [` ${p.trim().replace(/\s+/g, ' ')} `, id]))
    .sort((a, b) => b[0].length - a[0].length);
const BRAND_LIST = entries(BRANDS);
const WORD_LIST = entries(WORDS);

const upiId = (t: Transaction) => /[a-z0-9._-]{2,}@[a-z][a-z0-9.]+/i.exec(t.note)?.[0].toLowerCase() ?? null;

/** What a remembered choice is stored under: the UPI ID when there is one, otherwise the name. */
export function payeeKey(t: Transaction): string {
  const upi = upiId(t);
  return upi ? `upi:${upi}` : `name:${spaced(t.payee).trim()}`;
}

/** What she can choose besides a category. Kept where a category id would be. */
export const CHOICES = { credit: '=credit', refund: '=refund', cashback: '=cashback', not_spending: '=self' } as const;
export const isKindChoice = (choice: string) => choice.startsWith('=');

/** The id keeps the direction: "bank|date|in|…" and "gpay|number|in|…". */
export function isMoneyIn(t: Transaction): boolean {
  const way = t.source === 'cash' ? undefined : /\|(in|out)\|/.exec(t.id)?.[1];
  return way ? way === 'in' : t.kind === 'credit' || t.kind === 'refund' || t.kind === 'cashback';
}

export const choiceOf = (t: Transaction): string | null =>
  t.kind === 'spend' ? t.categoryId : t.kind === 'atm' ? null : CHOICES[t.kind];

/** The payment with her choice applied. */
export function decide(t: Transaction, choice: string): Transaction {
  const kind = (Object.keys(CHOICES) as (keyof typeof CHOICES)[]).find((k) => CHOICES[k] === choice);
  const payee = t.source === 'gpay' && kind !== 'refund' ? withoutRefund(t).payee : t.payee;
  return { ...t, payee, kind: kind ?? 'spend', categoryId: kind ? null : choice };
}

/** "Some Shop refund" is still Some Shop. */
export const withoutRefund = (t: Transaction): Transaction => ({ ...t, payee: t.payee.replace(/(?<=\S) refund$/i, '') });

/** Money sent to a person or account, as opposed to a card used in a shop. */
const isTransfer = (t: Transaction) => /^(upi|imps|neft|rtgs|zelle|venmo|ach)\b|@/i.test(t.note);

export const ruleFor = (t: Transaction, categoryId: string): PayeeRule => ({
  key: payeeKey(t),
  name: t.payee,
  categoryId,
  ...(isTransfer(t) ? {} : { shop: true }),
});

/**
 * Finds her remembered choice for a payment, even when the bank writes the name a little differently:
 * the same UPI ID or name, then the same name under another UPI ID, then for shops a longer
 * version of the name ("Target" also covers "Target.com").
 */
export function matchRule(rules: PayeeRule[]) {
  const byKey = new Map(rules.map((r) => [r.key, r]));
  const byName = new Map<string, PayeeRule | null>();
  for (const r of rules) {
    const name = spaced(r.name);
    const other = byName.get(name);
    // Two people with one name and different choices: do not guess between them.
    byName.set(name, other !== undefined && other?.categoryId !== r.categoryId ? null : r);
  }
  const shops = rules.filter((r) => r.shop && spaced(r.name).length > 4).sort((a, b) => b.name.length - a.name.length);

  return (t: Transaction): PayeeRule | null => {
    const name = spaced(t.payee);
    const exact = byKey.get(payeeKey(t)) ?? byName.get(name);
    if (exact || isTransfer(t)) return exact ?? null;
    const longer = shops.find((r) => name.startsWith(spaced(r.name)));
    // "Uber" must not swallow "Uber Eats", which is a known shop of its own.
    return longer && (known(t)?.phrase.length ?? 0) <= spaced(longer.name).length ? longer : null;
  };
}

/** A category she made and named after a shop collects that shop by itself. */
export function ownCategory(t: Transaction, categories: Category[]): string | null {
  const name = spaced(t.payee);
  const own = categories.filter((c) => c.own && spaced(c.name).length > 4 && name.includes(spaced(c.name)));
  return own.sort((a, b) => b.name.length - a.name.length)[0]?.id ?? null;
}

/** The category this payee clearly belongs to, or null. A person's name never matches anything. */
export const knownCategory = (t: Transaction): string | null => known(t)?.id ?? null;

// Also shops, though not in the lists above.
const OTHER_SHOPS = /\breliance retail\b/i;

/** Money back from a shop is a refund. From anyone else it is simply money received. */
export const isShop = (name: string) => OTHER_SHOPS.test(name) || BRAND_LIST.some(([phrase]) => spaced(name).includes(phrase));

function known(t: Transaction): { phrase: string; id: string } | null {
  const name = spaced(t.payee);
  // Bank wording around a card purchase can hide the shop name, so look there too. UPI notes
  // are left alone because they mention apps and banks that have nothing to do with the shop.
  const where = name + spaced(upiId(t)?.split('@')[0] ?? '') + (isTransfer(t) ? '' : spaced(t.note));
  const found =
    BRAND_LIST.find(([phrase]) => where.includes(phrase)) ?? WORD_LIST.find(([phrase]) => name.includes(phrase));
  return found ? { phrase: found[0], id: found[1] } : null;
}
