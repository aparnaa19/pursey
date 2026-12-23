import { expect, it, vi } from 'vitest';

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false }) }); });
import { firstTapFrom, insideAnotherApp, phoneFrom } from '../src/device';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9';
it.each([
  ['Safari', `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`, 5, 'iphone', false],
  ['Chrome on iPhone', `${IOS} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 5, 'iphone', false],
  ['Instagram on iPhone', `${IOS} Mobile/15E148 Instagram 390.0.0.0 (iPhone16,1; iOS 18_5)`, 5, 'iphone', true],
  ['another app on iPhone', `${IOS} Mobile/15E148`, 5, 'iphone', true],
  ['iPad', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', 5, 'iphone', false],
  ['Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', 0, null, false],
  ['Chrome on Android', `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36`, 5, 'android', false],
  ['Instagram on Android', `${ANDROID}; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Instagram 390.0.0.0 Android`, 5, 'android', true],
  ['Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', 10, null, false],
])('recognises %s', (_, agent, touch, phone, inside) => {
  expect(phoneFrom(agent, touch)).toBe(phone);
  expect(insideAnotherApp(agent, phoneFrom(agent, touch))).toBe(inside);
});

const NEW = IOS.replace('18_5', '18_7'); // What Safari 26 and later say, whatever the real version is.
it.each([
  ['iOS 18', `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`, 'share'],
  ['iOS 26', `${NEW} Version/26.2 Mobile/15E148 Safari/604.1`, 'dots'],
  ['iOS 27', `${NEW} Version/27.1 Mobile/15E148 Safari/604.1`, 'lines'],
  ['a later iOS', `${NEW} Version/28.0 Mobile/15E148 Safari/604.1`, 'lines'],
  ['iPad', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15', 'top'],
  ['Chrome', `${IOS} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 'top'],
  ['Firefox', `${IOS} FxiOS/140.0 Mobile/15E148 Safari/605.1.15`, 'menu'],
])('the install guide knows the first button on %s', (_, agent, tap) => {
  expect(firstTapFrom(agent)).toBe(tap);
});
