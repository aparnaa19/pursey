import { mdiChevronRight, mdiCloudUploadOutline } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { GoogleClosed, googleReady, loadGoogle, signIn, signedIn } from './google';
import { Badge, Icon } from './Icon';
import { paths } from './router';
import { link, needsSaving, syncNow } from './sync';

/** On Home when Google backup is on, there is something new, and Google wants a tap before it can be saved. */
export function BackupReminder() {
  const show = useLiveQuery(async () => (await needsSaving()) && !signedIn());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (show) loadGoogle().catch(() => {});
  }, [show]);

  if (!googleReady || !(show || busy)) return null;

  const save = async () => {
    setBusy(true);
    try {
      await signIn('save', (await link())?.email);
      await syncNow();
    } catch (e) {
      // The Backup screen can explain what went wrong. If she just closed Google, there is nothing to explain.
      if (!(e instanceof GoogleClosed)) location.hash = paths.backup;
    }
    setBusy(false);
  };

  return (
    <button className="card row choose-link card-button" disabled={busy} onClick={() => void save()}>
      <Badge path={mdiCloudUploadOutline} colour="var(--rose)" />
      <strong className="row-main">{busy ? 'Backing up…' : 'Back up now'}</strong>
      <Icon path={mdiChevronRight} />
    </button>
  );
}
