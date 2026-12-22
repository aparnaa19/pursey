import { addDays, isRealDate, longDateLabel, monthLabel, monthOf, shiftMonth } from './dates';

export interface Period {
  from: string;
  to: string;
  /** Fits after "You spent ₹500 …", like "on Monday, 23 November 2026" or "this month". */
  label: string;
}

export interface PeriodResult {
  period: Period | null;
  /** Set when a date was typed that cannot be used, with the reason. */
  problem: string | null;
  /** The text without the words that described the time. */
  rest: string;
}

const MONTH_NAMES = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_NAMES = 'sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?';
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const pad = (n: number | string) => String(n).padStart(2, '0');
const monthNumber = (name: string) => MONTH_KEYS.indexOf(name.slice(0, 3)) + 1;
const lastDay = (month: string) => addDays(`${shiftMonth(month, 1)}-01`, -1);

/** Finds one time or date in lower-case text. A date without a year means the latest one that is not in the future. */
export function parsePeriod(text: string, now: string): PeriodResult {
  let rest = ` ${text} `;
  let problem: string | null = null;
  const take = (pattern: RegExp): RegExpExecArray | null => {
    const match = pattern.exec(rest);
    if (match) rest = rest.replace(match[0], ' @ ');
    return match;
  };
  const finish = (period: Period | null): PeriodResult => {
    if (period && period.from > now) {
      problem = `${period.from === period.to ? longDateLabel(period.from) : 'That'} hasn’t happened yet.`;
    }
    const words = rest.replace(/@/g, ' ').replace(/\s+/g, ' ').trim();
    return { period: problem ? null : period, problem, rest: words };
  };
  const day = (date: string, label = `on ${longDateLabel(date)}`): Period => ({ from: date, to: date, label });
  const wholeMonth = (month: string, label = `in ${monthLabel(month)}`): Period => ({
    from: `${month}-01`, to: lastDay(month), label,
  });

  function fullDate(d: string, m: number, y?: string): string | null {
    const tail = `${pad(m)}-${pad(d)}`;
    if (y) {
      const date = `${y.length === 2 ? '20' + y : y}-${tail}`;
      if (isRealDate(date)) return date;
    } else {
      const year = Number(now.slice(0, 4));
      // Eight years back is enough to reach a 29 February.
      for (let back = 0; back <= 8; back++) {
        const date = `${year - back}-${tail}`;
        if (isRealDate(date) && date <= now) return date;
      }
    }
    problem = 'That date doesn’t exist. Can you check it?';
    return null;
  }

  function takeDate(): string | null {
    let m = take(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?\b/);
    if (m) return fullDate(m[1], Number(m[2]), m[3]);
    m = take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_NAMES})\\b(?:\\s+(\\d{4})\\b)?`));
    if (m) return fullDate(m[1], monthNumber(m[2]), m[3]);
    m = take(new RegExp(`\\b(${MONTH_NAMES})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s+(\\d{4})\\b)?`));
    if (m) return fullDate(m[2], monthNumber(m[1]), m[3]);
    return null;
  }

  const first = takeDate();
  if (first) {
    const second = /@\s*(?:to|till|until|and|-)\s/.test(rest) ? takeDate() : null;
    // "Thursday, 23 November": the date decides, so drop the weekday.
    take(new RegExp(`\\b(?:${DAY_NAMES})\\b`));
    if (second && second !== first) {
      const [from, to] = [first, second].sort();
      rest = rest.replace(/\b(from|between)\b/, ' ').replace(/@\s*(to|till|until|and|-)\s*@/, ' ');
      return finish({ from, to, label: `from ${longDateLabel(from)} to ${longDateLabel(to)}` });
    }
    return finish(day(first));
  }
  if (problem) return finish(null);

  if (take(/\bday before yesterday\b/)) return finish(day(addDays(now, -2)));
  if (take(/\byesterday\b/)) return finish(day(addDays(now, -1), 'yesterday'));
  if (take(/\btoday\b/)) return finish(day(now, 'today'));

  const month = monthOf(now);
  const weekday = (date: string) => {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y, m - 1, d).getDay();
  };

  let m = take(/\b(?:last|past|previous)\s+(\d{1,3})\s+(day|week|month)s?\b/);
  if (m) {
    const n = Number(m[1]);
    const from =
      m[2] === 'month' ? `${shiftMonth(month, 1 - n)}-01` : addDays(now, 1 - n * (m[2] === 'week' ? 7 : 1));
    return finish({ from, to: now, label: `in the last ${n} ${m[2]}${n === 1 ? '' : 's'}` });
  }
  m = take(/\b(this|last|previous)\s+(week|month|year)\b/);
  if (m) {
    const back = m[1] === 'this' ? 0 : 1;
    const label = `${back ? 'last' : 'this'} ${m[2]}`;
    if (m[2] === 'month') return finish(wholeMonth(shiftMonth(month, -back), label));
    if (m[2] === 'week') {
      const start = addDays(now, -weekday(now) - 7 * back);
      return finish({ from: start, to: addDays(start, 6), label });
    }
    const year = Number(now.slice(0, 4)) - back;
    return finish({ from: `${year}-01-01`, to: `${year}-12-31`, label });
  }

  // "may" is also an ordinary word, so it needs "in May", "May 2025" and so on.
  m =
    take(new RegExp(`\\b(?:in|of|for|during|last|this)\\s+(${MONTH_NAMES})\\b(?:\\s+(\\d{4})\\b)?`)) ??
    take(new RegExp(`\\b(${MONTH_NAMES})\\s+(\\d{4})\\b`)) ??
    take(new RegExp(`\\b(${MONTH_NAMES.replace('|may', '')})\\b`));
  if (m) {
    const number = pad(monthNumber(m[1]));
    const year = Number(now.slice(0, 4));
    const wanted = m[2] ? `${m[2]}-${number}` : `${year}-${number}` <= month ? `${year}-${number}` : `${year - 1}-${number}`;
    return finish(wholeMonth(wanted));
  }

  m = take(new RegExp(`\\b(last\\s+)?(${DAY_NAMES})\\b`));
  if (m) {
    let back = (weekday(now) - DAY_KEYS.indexOf(m[2].slice(0, 3)) + 7) % 7;
    if (back === 0 && m[1]) back = 7;
    return finish(day(addDays(now, -back)));
  }

  m = take(/\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/);
  if (m) {
    for (let back = 0; back < 12; back++) {
      const date = `${shiftMonth(month, -back)}-${pad(m[1])}`;
      if (isRealDate(date) && date <= now) return finish(day(date));
    }
    problem = 'That date doesn’t exist. Can you check it?';
    return finish(null);
  }

  m = take(/\b(?:in\s+)?(20\d{2})\b/);
  if (m) return finish({ from: `${m[1]}-01-01`, to: `${m[1]}-12-31`, label: `in ${m[1]}` });

  return finish(null);
}
