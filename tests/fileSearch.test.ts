import { expect, it } from 'vitest';
import { fileMatches } from '../src/lib/fileSearch';

const dates = ['2026-11-05', '2026-12-01'];
it.each([
  ['', true], ['  ', true], ['BANK', true], ['nov', true], ['November 2026', true], ['nov 2026', true],
  ['bank dec', true], [' bank ', true], ['2025', false], ['jan', false], ['bank jan', false], ['.*', false],
])('searching files for "%s" gives %s', (search, found) => {
  expect(fileMatches(search, 'My-Bank_statement.pdf', dates)).toBe(found);
});
