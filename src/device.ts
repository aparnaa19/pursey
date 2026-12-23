// Which phone this is, and whether the app was opened from its own icon.
import { useSyncExternalStore } from 'react';

export type Phone = 'iphone' | 'android' | null;

export function phoneFrom(agent: string, touchPoints: number): Phone {
  if (/iPhone|iPad|iPod/.test(agent)) return 'iphone';
  // iPads say they are Macs, but Macs have no touch screen.
  if (/Macintosh/.test(agent) && touchPoints > 1) return 'iphone';
  return /Android/.test(agent) ? 'android' : null;
}

/** Instagram and similar open links in their own small browser, where Google login and installing are blocked. */
export function insideAnotherApp(agent: string, phone: Phone): boolean {
  if (/Instagram|FBAN|FBAV|FB_IAB|Snapchat|LinkedInApp|Twitter|TikTok|musical_ly|BytedanceWebview|\bLine\//i.test(agent)) return true;
  return (phone === 'iphone' && !/Safari\//.test(agent)) || (phone === 'android' && /; wv\)/.test(agent));
}

/** The first button to tap on the way to Share. Safari keeps moving it, so the guide draws the one this iPhone has. */
export type FirstTap = 'share' | 'dots' | 'lines' | 'top' | 'menu';

export function firstTapFrom(agent: string): FirstTap {
  if (/CriOS/.test(agent)) return 'top';
  if (/FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|Brave|YaBrowser/.test(agent)) return 'menu';
  if (!/iPhone|iPod/.test(agent)) return 'top'; // iPad
  // From 26 on, Safari no longer gives the real iOS version, only its own.
  const version = Number(/Version\/(\d+)/.exec(agent)?.[1] ?? 0);
  return version >= 27 ? 'lines' : version === 26 ? 'dots' : 'share';
}

export const phone = phoneFrom(navigator.userAgent, navigator.maxTouchPoints);
export const installed =
  (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
export const trapped = !installed && insideAnotherApp(navigator.userAgent, phone);

/** The address to share. */
export const appLink = () => location.origin + location.pathname.replace(/index\.html$/, '');

// Android offers its own install window. It has to be caught early and opened later, from a tap.
interface InstallOffer extends Event { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }
let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();
const setOffer = (next: InstallOffer | null) => {
  offer = next;
  listeners.forEach((tell) => tell());
};

export function watchForInstallOffer() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    setOffer(e as InstallOffer);
  });
}

export const useInstallOffer = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, () => offer);

export async function install(): Promise<boolean> {
  const current = offer;
  if (!current) return false;
  setOffer(null); // Each offer works once.
  return (await current.prompt()).outcome === 'accepted';
}

/** Keeps the app on the phone for use without internet, and switches to a new version when it is opened. */
export async function startOffline(canReload: boolean) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const worker = await navigator.serviceWorker.register('./sw.js');
    if (worker.waiting && navigator.serviceWorker.controller && canReload) {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      worker.waiting.postMessage('use-new-version');
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) worker.update().catch(() => {});
    });
  } catch {
    // The app still works, just not without internet.
  }
}
