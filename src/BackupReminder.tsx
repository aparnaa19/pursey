import { mdiChevronRight, mdiCloudUploadOutline } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { GoogleClosed, googleReady, loadGoogle, signIn, signedIn } from './google';
import { Badge, Icon } from './Icon';
import { paths } from './router';
import { link, needsSaving, syncNow } from './sync';

/** There is something new, and Google wants a tap before it can be saved. */
export const useNeedsBackup = () => useLiveQuery(async () => googleReady && (await needsSaving()) && !signedIn()) ?? false;

/** At the top of Settings. The Settings button shows a dot at the same time. */
export function BackupReminder() {
  const show = useNeedsBackup();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (show) loadGoogle().catch(() => {});
  }, [show]);

  if (!(show || busy)) return null;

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
      <strong className="row-main">{busy ? 'Backing up…' : 'Back up now'}<small>You have new changes</small></strong>
      <Icon path={mdiChevronRight} />
    </button>
  );
}
