// Google sign-in and the one private file this app keeps in her own Google Drive.
// The app can only see that file, never the rest of her Drive or her email.
import { appLink, installed, phone } from './device';

const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE_NAME = 'pursey-backup.json';
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

export const googleReady = CLIENT_ID !== '';

export class GoogleProblem extends Error {}
/** She came back without signing in. */
export class GoogleClosed extends GoogleProblem {}

interface TokenReply { access_token?: string; expires_in?: number | string; scope?: string; error?: string }
interface GoogleAccounts {
  accounts: { oauth2: { initTokenClient(options: object): { requestAccessToken(): void } } };
}
const google = () => (window as unknown as { google?: GoogleAccounts }).google;

// Google's pop-up window is unreliable in apps opened from a phone's Home Screen,
// so phones go to Google's page and come back instead.
const byPage = installed || phone !== null;

let loading: Promise<void> | null = null;

/** Fetch Google's sign-in code early, so the window can open the moment she taps. */
export function loadGoogle(): Promise<void> {
  if (byPage) return Promise.resolve();
  loading ??= new Promise<void>((done, fail) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => done();
    script.onerror = () => {
      script.remove();
      loading = null;
      fail(new GoogleProblem('I can’t reach Google. Check the internet and try again.'));
    };
    document.head.append(script);
  });
  return loading;
}

// Kept in memory only: it works for about an hour and is gone when the app closes.
let token: { value: string; until: number } | null = null;
export const signedIn = () => token !== null && Date.now() < token.until;
export const signOut = () => { token = null; };

/** What she was doing when she went to Google, so it can be finished when she comes back. */
export type Purpose = 'login' | 'save' | 'logout';
export interface Returned { purpose: Purpose; problem?: string }
const TRIP = 'google-trip';
const CLOSED = 'Google sign-in was closed, so nothing changed.';
const NOT_ALLOWED = 'Google didn’t give permission to save. Try again and tick the box if you see one.';

function goToGoogle(purpose: Purpose, email?: string): Promise<never> {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(TRIP, JSON.stringify({ state, purpose, route: location.hash, at: Date.now() }));
  // If she comes back with the Back button, start fresh rather than show a stuck button.
  window.addEventListener('pageshow', (e) => e.persisted && location.reload());
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: appLink(),
    response_type: 'token',
    scope: SCOPE,
    state,
    ...(email ? { login_hint: email } : { prompt: 'select_account' }),
  }));
  // Usually this page is gone now. But an installed app can show Google on top of itself, and she can close that.
  return new Promise((_, fail) => {
    const stillHere = () => fail(new GoogleClosed(CLOSED));
    setTimeout(() => { if (!document.hidden) stillHere(); }, 12_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(stillHere, 2000); });
  });
}

function comeBack(): Returned | null {
  const reply = new URLSearchParams(location.hash.slice(1));
  if (!reply.has('state') || !(reply.has('access_token') || reply.has('error'))) return null;
  let trip: { state: string; purpose: Purpose; route: string; at: number } | null = null;
  try {
    trip = JSON.parse(localStorage.getItem(TRIP) ?? 'null');
    localStorage.removeItem(TRIP);
  } catch {
    // Treated as a reply we didn't ask for.
  }
  // Take the key out of the address straight away.
  // Logging in always starts at Home.
  const route = trip && trip.purpose !== 'login' ? trip.route : '';
  history.replaceState(null, '', location.pathname + location.search + route);
  // Only accept a reply to a question this app asked, a short while ago.
  if (!trip || trip.state !== reply.get('state') || Date.now() - trip.at > 15 * 60_000) return null;
  const { purpose } = trip;
  if (reply.has('error')) return { purpose, problem: CLOSED };
  if (reply.has('scope') && !reply.get('scope')!.split(' ').includes(SCOPE)) return { purpose, problem: NOT_ALLOWED };
  keepToken(reply.get('access_token')!, Number(reply.get('expires_in')));
  return { purpose };
}

// Stop using it a minute early, so it never runs out half-way.
function keepToken(value: string, seconds: number) {
  token = { value, until: Date.now() + (seconds - 60) * 1000 };
}

/** Set when the app was just opened by coming back from Google. */
export const returned = comeBack();

/** Must start from a tap, or the browser blocks Google's window. On phones this leaves the page: see Returned. */
export async function signIn(purpose: Purpose, email?: string): Promise<void> {
  if (signedIn()) return;
  if (byPage) return goToGoogle(purpose, email);
  await loadGoogle();
  const reply = await new Promise<TokenReply>((done, fail) => {
    google()!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      prompt: email ? '' : 'select_account',
      ...(email && { login_hint: email }),
      callback: done,
      error_callback: (e: { type?: string }) =>
        fail(e.type === 'popup_failed_to_open'
          ? new GoogleProblem('The phone blocked Google’s window. Allow pop-ups and try again.')
          : new GoogleClosed(CLOSED)),
    }).requestAccessToken();
  });
  if (!reply.access_token) throw new GoogleProblem('Google sign-in didn’t finish. Please try again.');
  if (!reply.scope?.split(' ').includes(SCOPE)) {
    throw new GoogleProblem(NOT_ALLOWED);
  }
  keepToken(reply.access_token, Number(reply.expires_in));
}

async function call(url: string, options: RequestInit = {}): Promise<Response> {
  let reply: Response;
  // On a weak signal an answer may never come. Also covers reading the answer.
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 20_000);
  try {
    reply = await fetch(url, { ...options, signal: stop.signal, headers: { ...options.headers, Authorization: `Bearer ${token?.value}` } });
  } catch {
    throw new GoogleProblem('No internet just now. Your data is still safe on this phone.');
  }
  if (reply.status === 401) {
    signOut();
    throw new GoogleProblem('Google needs you to sign in again.');
  }
  if (!reply.ok) throw new GoogleProblem('Google couldn’t save it just now. Please try again later.');
  return reply;
}

export async function findCopy(): Promise<{ id: string; text: string } | null> {
  const query = 'spaces=appDataFolder&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id)' +
    `&q=${encodeURIComponent(`name='${FILE_NAME}'`)}`;
  const { files } = await (await call(`${FILES}?${query}`)).json();
  if (!files?.length) return null;
  const { id } = files[0];
  return { id, text: await (await call(`${FILES}/${id}?alt=media`, { cache: 'no-store' })).text() };
}

/** Returns the file's id. */
export async function saveCopy(text: string, id?: string): Promise<string> {
  if (id) {
    await call(`${UPLOAD}/${id}?uploadType=media`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text,
    });
    return id;
  }
  const edge = 'pursey-part';
  const about = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] });
  const reply = await call(`${UPLOAD}?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${edge}` },
    body: [
      `--${edge}`, 'Content-Type: application/json; charset=UTF-8', '', about,
      `--${edge}`, 'Content-Type: application/json', '', text, `--${edge}--`, '',
    ].join('\r\n'),
  });
  return (await reply.json()).id;
}

/** To show which Gmail is used and greet her by name. The backup works without it. */
export async function whoIsIt(): Promise<{ email: string; name: string }> {
  try {
    const reply = await call('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)');
    const { user } = await reply.json();
    return { email: user?.emailAddress ?? '', name: user?.displayName ?? '' };
  } catch {
    return { email: '', name: '' };
  }
}
