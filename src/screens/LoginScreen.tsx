import { useEffect, useState } from 'react';
import { logIn, why } from '../account';
import { googleReady, loadGoogle } from '../google';
import { Purse } from '../Purse';

export function LoginScreen({ startProblem, onLoggedIn, onTry }: { startProblem: string; onLoggedIn: (message: string) => void; onTry: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(startProblem);

  useEffect(() => {
    if (googleReady) loadGoogle().catch(() => {});
  }, []);

  const start = async () => {
    setBusy(true);
    setProblem('');
    try {
      onLoggedIn(await logIn());
    } catch (e) {
      setProblem(why(e, 'That didn’t work. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <main className="opening login">
      <Purse mood="happy" size={150} />
      <h1 className="opening-name">Hi! I’m Pursey</h1>
      <p>Log in with your Gmail and I’ll keep everything safe, even if you change phones.</p>
      <p className="problem" role="status">{problem}</p>
      {googleReady ? (
        <>
          <button className="button" disabled={busy} onClick={() => void start()}>
            {busy ? 'Getting your things…' : 'Continue with Google'}
          </button>
          <div className="login-tip">
            <strong>First time? Google will ask your permission.</strong>
            <p>It’s only so I can save my own backup in your Drive. Google may call me “{location.host}”. That’s me!</p>
          </div>
        </>
      ) : (
        <>
          <button className="button" disabled>Continue with Google</button>
          <p className="login-note">Google login isn’t switched on yet.</p>
          <button className="button button-plain" onClick={onTry}>Try without it for now</button>
        </>
      )}
      <small>Kept privately in your own Google Drive. I can’t see your emails or other files. <a className="text-link" href="./privacy.html" target="_blank" rel="noreferrer">Privacy</a></small>
    </main>
  );
}
