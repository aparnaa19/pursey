import { mdiAccountHeart, mdiChevronRight, mdiCloudUploadOutline, mdiCurrencyUsd, mdiLogout, mdiPalette, mdiShape, mdiShareVariant, mdiStar } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { BackupReminder } from '../BackupReminder';
import { appLink } from '../device';
import { REPO_URL } from '../project';
import { Badge, Icon } from '../Icon';
import { LogOutSheet } from '../LogOut';
import { useLook } from '../look';
import { NameSheet } from '../NameSheet';
import { paths } from '../router';
import { link } from '../sync';

/** Shares only the link, never any of her data. Returns what to say. */
async function shareApp(): Promise<string> {
  const url = appLink();
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Pursey', url });
      return '';
    }
    await navigator.clipboard.writeText(url);
    return 'Link copied';
  } catch (e) {
    return (e as Error).name === 'AbortError' ? '' : url;
  }
}

export function SettingsScreen({ onTryingOver }: { onTryingOver: () => void }) {
  const account = useLiveQuery(link);
  const { currency, name } = useLook();
  const [naming, setNaming] = useState(false);
  const [shared, setShared] = useState('');
  const [leaving, setLeaving] = useState(false);

  return (
    <main className="screen">
      <header className="title-bar">
        <h1>Settings</h1>
      </header>

      <BackupReminder />

      <button className="card row choose-link card-button" onClick={() => setNaming(true)}>
        <Badge path={mdiAccountHeart} colour="var(--rose)" />
        <strong className="row-main">Your name<small>{name || 'So I can greet you'}</small></strong>
        <Icon path={mdiChevronRight} />
      </button>
      {naming && <NameSheet onClose={() => setNaming(false)} />}

      <a className="card row choose-link" href={paths.appearance}>
        <Badge path={mdiPalette} colour="var(--rose)" />
        <strong className="row-main">Appearance<small>Colour, light or dark, font</small></strong>
        <Icon path={mdiChevronRight} />
      </a>

      <a className="card row choose-link" href={paths.currency}>
        <Badge path={mdiCurrencyUsd} colour="var(--rose)" />
        <strong className="row-main">Currency<small>{currency ? '$ US dollars' : '₹ Indian rupees'}</small></strong>
        <Icon path={mdiChevronRight} />
      </a>

      <a className="card row choose-link" href={paths.categories}>
        <Badge path={mdiShape} colour="var(--rose)" />
        <strong className="row-main">Categories</strong>
        <Icon path={mdiChevronRight} />
      </a>

      <a className="card row choose-link" href={paths.backup}>
        <Badge path={mdiCloudUploadOutline} colour="var(--rose)" />
        <strong className="row-main">Account and backup{account?.email && <small>{account.email}</small>}</strong>
        <Icon path={mdiChevronRight} />
      </a>

      <button className="card row choose-link card-button" onClick={() => void shareApp().then(setShared)}>
        <Badge path={mdiShareVariant} colour="var(--rose)" />
        <strong className="row-main">Share with a friend{shared && <small role="status">{shared}</small>}</strong>
      </button>

      <a className="card row choose-link" href={REPO_URL} target="_blank" rel="noreferrer">
        <Badge path={mdiStar} colour="#d99a17" />
        <strong className="row-main">Star it on GitHub<small>It helps other people find it</small></strong>
        <Icon path={mdiChevronRight} />
      </a>

      <button className="card row choose-link card-button" onClick={() => setLeaving(true)}>
        <Badge path={mdiLogout} />
        <strong className="row-main">Log out</strong>
      </button>
      {leaving && <LogOutSheet onClose={() => setLeaving(false)} onTryingOver={onTryingOver} />}

      <p className="soon"><a className="text-link" href="./privacy.html" target="_blank" rel="noreferrer">Privacy</a></p>
    </main>
  );
}
