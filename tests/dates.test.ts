import { expect, it } from 'vitest';
import {
  addDays, dateLabel, daysOf, isPeriod, isRealDate, periodFrom, periodLabel, touches, longDateLabel, monthGrid, monthLabel, monthsBetween, shiftMonth, toIsoDate,
} from '../src/lib/dates';

it('uses the local day, even just after midnight', () => {
  expect(toIsoDate(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
});

it('steps across month and year ends', () => {
  expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
});

it('rejects dates that do not exist', () => {
  expect(isRealDate('2026-02-28')).toBe(true);
  expect(isRealDate('2026-02-30')).toBe(false);
  expect(isRealDate('')).toBe(false);
});

it('writes dates day first', () => {
  expect(dateLabel('2026-04-03')).toBe('3 Apr 2026');
  expect(monthLabel('2026-12')).toBe('December 2026');
});

it('lays out a month with weeks starting on Sunday', () => {
  const december = monthGrid('2026-12');
  expect(december.blanks).toBe(2); // 1 December 2026 is a Tuesday
  expect(december.days).toHaveLength(31);
  expect(december.days[21]).toBe('2026-12-22');
  expect(monthGrid('2028-02').days).toHaveLength(29);
  expect(monthGrid('2026-02')).toMatchObject({ blanks: 0 });
});

it('lists months across years', () => {
  expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  expect(monthsBetween('2023-12', '2026-12')).toHaveLength(37);
});

it('writes the full day', () => {
  expect(longDateLabel('2026-12-22')).toBe('Tuesday, 22 December 2026');
});

it.each([
  ['all', 'All months'], ['2026-11', 'November 2026'], ['2026-11-05_2026-11-05', '5 Nov 2026'], ['2026-11-05_2026-11-09', '5 to 9 Nov 2026'],
  ['2026-10-28_2026-11-03', '28 Oct to 3 Nov 2026'], ['2025-12-28_2026-01-03', '28 Dec 2025 to 3 Jan 2026'], ['2026-10-01_2026-12-31', 'Oct to Dec 2026'],
  ['2025-12-01_2026-02-28', 'Dec 2025 to Feb 2026'], ['2026-01-01_2026-12-31', '2026'],
])('names the period %s', (period, label) => {
  expect(isPeriod(period)).toBe(true);
  expect(periodLabel(period)).toBe(label);
});

it.each(['', 'home', '2026-13', '2026-11-09_2026-11-05', '2026-02-30_2026-03-01', '2026-11-05', '2026-11-05_', '2026-11-05_2026-11-06_2026-11-07'])('rejects the period "%s"', (text) => {
  expect(isPeriod(text)).toBe(false);
});

it('makes whole months out of days', () => {
  expect(periodFrom('2026-11-05', '2026-11-09')).toBe('2026-11');
  expect(periodFrom('2026-11-05', '2027-02-09')).toBe('2026-11-01_2027-02-28');
  expect(daysOf('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  expect(touches('2026-10-28_2026-11-03', '2026-11')).toBe(true);
  expect(touches('2026-10-28_2026-11-03', '2026-12')).toBe(false);
});
