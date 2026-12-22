import { mdiChevronRight, mdiCloudUploadOutline, mdiLogout, mdiShape, mdiShareVariant, mdiStar } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { appLink } from '../device';
import { REPO_URL } from '../project';
import { addDemo, removeDemo } from '../demo';
import { Badge, Icon } from '../Icon';
import { LogOutSheet } from '../LogOut';
import { changeLook, FONTS, MODES, THEMES, useLook } from '../look';
import { monthOf, today } from '../lib/dates';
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
  const [shared, setShared] = useState('');
  const [leaving, setLeaving] = useState(false);
  const look = useLook();
  const goHome = () => {
    location.hash = paths.home(monthOf(today()));
  };

  return (
    <main className="screen">
      <header className="title-bar">
        <h1>Settings</h1>
      </header>

      <section className="card">
        <fieldset className="setting">
          <legend>Colour</legend>
          <div className="swatches">
            {THEMES.map((t) => (
              <label key={t.id}>
                <input
                  type="radio"
                  name="theme"
                  checked={look.theme === t.id}
                  onChange={() => changeLook({ theme: t.id })}
                />
                <span>
                  <i style={{ background: t.colour }} />
                  {t.name}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="setting">
          <legend>Light or dark</legend>
          <div className="segments">
            {MODES.map((m) => (
              <label key={m.id}>
                <input
                  type="radio"
                  name="mode"
                  checked={look.mode === m.id}
                  onChange={() => changeLook({ mode: m.id })}
                />
                <span>{m.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="setting">
          <legend>Font</legend>
          <div className="fonts">
            {FONTS.map((f) => (
              <label key={f.id}>
                <input
                  type="radio"
                  name="font"
                  checked={look.font === f.id}
                  onChange={() => changeLook({ font: f.id })}
                />
                <span style={{ fontFamily: `${f.family}, sans-serif` }}>{f.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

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

      {import.meta.env.DEV && (
        <section className="card">
          <h2 className="section-title">For testing only</h2>
          <button className="row" onClick={() => void addDemo().then(goHome)}>
            Add fake data
          </button>
          <button className="row" onClick={() => void removeDemo().then(goHome)}>
            Remove fake data
          </button>
        </section>
      )}

      <p className="soon"><a className="text-link" href="./privacy.html" target="_blank" rel="noreferrer">Privacy</a></p>
    </main>
  );
}
