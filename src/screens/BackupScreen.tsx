import { mdiArrowLeft, mdiFileDownloadOutline, mdiFileUploadOutline } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { BadCopy, bringIn, countPayments, fromText, takeItems, toText } from '../backup';
import { googleReady, GoogleProblem, loadGoogle, signIn } from '../google';
import { Badge, Icon } from '../Icon';
import { today } from '../lib/dates';
import { Purse } from '../Purse';
import { goBack } from '../router';
import { link, needsSaving, syncNow } from '../sync';

const payments = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;
const when = (at: number) =>
  new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

async function saveFile() {
  const name = `pursey-${today()}.json`;
  const file = new File([toText(await takeItems())], name, { type: 'application/json' });
  // iPhones offer Files, WhatsApp and so on. Elsewhere it goes to Downloads.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'Copy made. Keep it somewhere safe.';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return '';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return 'Copy saved in Downloads. Keep it somewhere safe.';
}

export function BackupScreen() {
  const google = useLiveQuery(link);
  const waiting = useLiveQuery(needsSaving);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (googleReady) loadGoogle().catch(() => {});
  }, []);

  const run = async (job: () => Promise<string>) => {
    setBusy(true);
    setMessage('');
    try {
      setMessage(await job());
    } catch (e) {
      setMessage(e instanceof GoogleProblem || e instanceof BadCopy ? e.message : 'That didn’t work. Nothing was lost. Please try again.');
    }
    setBusy(false);
  };

  const saveNow = () =>
    run(async () => {
      await signIn('save', google?.email);
      await syncNow();
      return 'All backed up!';
    });

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Account and backup</h1>
      </header>

      <p className="backup-message" role="status">{busy ? 'One moment…' : message}</p>

      {google !== undefined && (
        <section className="card backup-google">
          <Purse mood={google && !waiting ? 'happy' : 'sleepy'} size={84} />
          {google ? (
            <>
              <h2>{waiting ? 'New changes to back up' : 'Everything is backed up'}</h2>
              <p>
                {google.email && <>{google.email}<br /></>}
                Last saved {when(google.at)}
              </p>
              <button className="button" disabled={busy} onClick={() => void saveNow()}>Back up now</button>
            </>
          ) : (
            <>
              <h2>Keep it safe with your Gmail</h2>
              <p>A private copy stays in your own Google Drive. On a new phone, use the same Gmail and everything comes back.</p>
              <p className="backup-note">Not switched on yet. It needs a one-time setup.</p>
            </>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="section-title">Or keep a file yourself</h2>
        <button className="row" disabled={busy} onClick={() => void run(saveFile)}>
          <Badge path={mdiFileDownloadOutline} colour="var(--rose)" />
          <span className="row-main">Save a copy<small>Anyone who has the file can read it</small></span>
        </button>
        <label className="row file-row">
          <Badge path={mdiFileUploadOutline} colour="var(--rose)" />
          <span className="row-main">Bring back a copy<small>Adds to what’s already here</small></span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void run(async () => `Welcome back! ${payments(countPayments(await bringIn(fromText(await file.text()))))} here now.`);
            }}
          />
        </label>
      </section>
    </main>
  );
}
