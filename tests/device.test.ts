import { expect, it, vi } from 'vitest';

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false }) }); });
import { insideAnotherApp, phoneFrom } from '../src/device';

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
