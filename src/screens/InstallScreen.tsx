import { mdiCheckCircle, mdiContentCopy, mdiDotsHorizontal, mdiDotsVertical, mdiExportVariant, mdiPlusBoxOutline } from '@mdi/js';
import { useState, type ReactNode } from 'react';
import { appLink, install, phone, trapped, useInstallOffer } from '../device';
import { Icon } from '../Icon';
import { Purse } from '../Purse';

function Step({ n, text, picture }: { n: number; text: ReactNode; picture: ReactNode }) {
  return (
    <li>
      <b>{n}</b>
      <div>
        <p>{text}</p>
        <div className="step-picture" aria-hidden="true">{picture}</div>
      </div>
    </li>
  );
}

const Bubble = ({ icon }: { icon: string }) => <span className="tap-here"><Icon path={icon} /></span>;
const MenuRow = ({ text, icon }: { text: string; icon?: string }) => (
  <span className="menu-row">{text}{icon && <Icon path={icon} />}</span>
);

function CopyLink() {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  return (
    <>
      <button
        className="button"
        onClick={() => void navigator.clipboard.writeText(appLink()).then(() => setCopied('yes'), () => setCopied('no'))}
      >
        <Icon path={copied === 'yes' ? mdiCheckCircle : mdiContentCopy} />
        {copied === 'yes' ? 'Link copied' : 'Copy the link'}
      </button>
      {copied === 'no' && <p className="link-text">{appLink()}</p>}
    </>
  );
}

/** Shown when the link is opened in a phone's browser. */
export function InstallScreen({ onStay }: { onStay: () => void }) {
  const offer = useInstallOffer();
  const [done, setDone] = useState(false);
  const browser = phone === 'iphone' ? 'Safari' : 'Chrome';

  if (done) {
    return (
      <main className="opening login">
        <Purse mood="happy" size={150} />
        <h1 className="opening-name">I’m on my way!</h1>
        <p>Close this page and look for my icon with your other apps.</p>
      </main>
    );
  }

  return (
    <main className="opening login install">
      <Purse mood="happy" size={104} />
      {trapped ? (
        <>
          <h1 className="opening-name">Open me in {browser}</h1>
          <p>This page is inside another app, so I can’t be installed from here.</p>
          <ol className="steps">
            <Step n={1} text="Tap the dots at the top" picture={<Bubble icon={phone === 'iphone' ? mdiDotsHorizontal : mdiDotsVertical} />} />
            <Step n={2} text={<>Tap <strong>Open in browser</strong></>} picture={<MenuRow text="Open in browser" />} />
          </ol>
          <p>No such button? Copy the link and paste it in {browser}.</p>
          <CopyLink />
        </>
      ) : phone === 'iphone' ? (
        <>
          <h1 className="opening-name">Put me on your iPhone</h1>
          <p>Three taps, just this once.</p>
          <ol className="steps">
            <Step
              n={1}
              text={<>Tap <strong>Share</strong>. If you can’t see it, tap the button next to the address first.</>}
              picture={<span className="browser-bar"><i /><Bubble icon={mdiExportVariant} /></span>}
            />
            <Step n={2} text={<>Scroll down and tap <strong>Add to Home Screen</strong></>} picture={<MenuRow text="Add to Home Screen" icon={mdiPlusBoxOutline} />} />
            <Step n={3} text={<>Tap <strong>Add</strong>, then open me from my new icon</>} picture={<img src="./apple-touch-icon.png" alt="" />} />
          </ol>
        </>
      ) : (
        <>
          <h1 className="opening-name">Put me on your phone</h1>
          {offer ? (
            <>
              <p>One tap, and I’ll sit with your other apps.</p>
              <button className="button" onClick={() => void install().then(setDone)}>Install</button>
            </>
          ) : (
            <ol className="steps">
              <Step n={1} text={<>Tap the <strong>three dots</strong> at the top</>} picture={<Bubble icon={mdiDotsVertical} />} />
              <Step n={2} text={<>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong></>} picture={<MenuRow text="Add to Home screen" />} />
              <Step n={3} text="Open me from my new icon" picture={<img src="./apple-touch-icon.png" alt="" />} />
            </ol>
          )}
        </>
      )}
      {!trapped && <button className="stay" onClick={onStay}>Use it in the browser instead</button>}
    </main>
  );
}
