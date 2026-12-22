import { useEffect, useState } from 'react';
import { logOut, STILL_IN, why } from './account';
import { googleReady, loadGoogle } from './google';
import { Sheet } from './Sheet';

/** Asks first, saves, then logs out. If saving fails she stays logged in and nothing is removed. */
export function LogOutSheet({ onClose, onTryingOver }: { onClose: () => void; onTryingOver: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (googleReady) loadGoogle().catch(() => {});
  }, []);

  const go = async () => {
    if (!googleReady) return onTryingOver();
    setBusy(true);
    setProblem('');
    try {
      await logOut(); // The login screen then replaces this one.
    } catch (e) {
      setProblem(`${STILL_IN} ${why(e, 'Something went wrong.')}`);
      setBusy(false);
    }
  };

  return (
    <Sheet label="Log out" onClose={() => !busy && onClose()}>
      <h2>Log out?</h2>
      <p className="hint">
        {googleReady
          ? 'I’ll save everything first. Log in again with the same Gmail and it all comes back.'
          : 'Google isn’t switched on yet, so your entries simply stay on this phone.'}
      </p>
      <p className="problem" role="status">{problem}</p>
      <button className="button" disabled={busy} onClick={() => void go()}>{busy ? 'Saving first…' : 'Log out'}</button>
      <button className="button button-plain" disabled={busy} onClick={onClose}>Stay</button>
    </Sheet>
  );
}
