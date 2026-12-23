import { expect, it } from 'vitest';
import { cleanName, firstName, hello } from '../src/lib/hello';

it.each([[2, 'Hello, Test'], [9, 'Good morning, Test'], [13, 'Good afternoon, Test'], [21, 'Good evening, Test']])('greets at %i:00', (hour, words) => {
  expect(hello('Test', hour)).toBe(words);
});
it('greets without a name', () => expect(hello('', 9)).toBe('Good morning'));
it.each([['Test Person', 'Test'], ['T. Person', 'Person'], ['T Person', 'Person'], [' Test ', 'Test'], ['T', 'T'], ['', '']])('first name of "%s" is "%s"', (full, first) => {
  expect(firstName(full)).toBe(first);
});
it('tidies a typed name', () => expect(cleanName(`  Test   Person ${'x'.repeat(40)}`)).toHaveLength(24));
