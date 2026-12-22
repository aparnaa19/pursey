import { describe, expect, it } from 'vitest';
import { formatPaise, formatShort, paiseToInput, parseAmount } from '../src/lib/money';

describe('formatPaise', () => {
  it.each([
    [0, '₹0'],
    [2000, '₹20'],
    [12345600, '₹1,23,456'],
    [1234567890, '₹1,23,45,678.90'],
    [5, '₹0.05'],
    [-150050, '−₹1,500.50'],
  ])('%i -> %s', (paise, text) => expect(formatPaise(paise)).toBe(text));
});

describe('formatShort', () => {
  it.each([
    [0, '₹0'], [89900, '₹899'], [125000, '₹1.3K'], [999000, '₹10K'], [2841800, '₹28K'],
    [9960000, '₹1L'], [12000000, '₹1.2L'], [995000000, '₹1Cr'],
  ])('%i -> %s', (paise, text) => expect(formatShort(paise)).toBe(text));
});

describe('parseAmount', () => {
  it.each([
    ['20', 2000],
    ['1,23,456.5', 12345650],
    ['₹ 99.99', 9999],
    ['12.', 1200],
    ['0.29', 29],
    ['1.15', 115],
  ])('%s -> %i', (text, paise) => expect(parseAmount(text)).toBe(paise));

  it.each(['', '0', '0.00', '-5', 'abc', '1.234', '12 34', '1234567890'])('rejects "%s"', (text) =>
    expect(parseAmount(text)).toBeNull(),
  );

  it('survives a trip through the edit form', () => {
    for (const paise of [1, 50, 100, 12350, 9999999]) {
      expect(parseAmount(paiseToInput(paise))).toBe(paise);
    }
  });
});
