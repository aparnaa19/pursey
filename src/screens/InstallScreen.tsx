import {
  mdiArrowDownBold, mdiBookOpenOutline, mdiCheckboxMultipleBlankOutline, mdiCheckCircle, mdiChevronLeft, mdiChevronRight, mdiContentCopy,
  mdiDotsHorizontal, mdiDotsVertical, mdiExportVariant, mdiPlusBoxOutline,
} from '@mdi/js';
import { useState, type ReactNode } from 'react';
import { appLink, firstTapFrom, install, phone, trapped, useInstallOffer } from '../device';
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

/** Safari's page menu: three lines, the last one shorter. */
const LINES = 'M3 5h18v2H3zM3 11h18v2H3zM3 17h12v2H3z';

/** The button to tap, with an arrow above it. */
const Target = ({ icon }: { icon: string }) => (
  <span className="target">
    <span className="target-arrow"><Icon path={mdiArrowDownBold} size={24} /></span>
    <Bubble icon={icon} />
  </span>
);
const Address = ({ children }: { children?: ReactNode }) => <span className="address">{children}<em>{location.host}</em></span>;

/** The first step or two, up to Share, drawn like the browser bar on this iPhone. */
function stepsToShare(): { text: ReactNode; picture: ReactNode }[] {
  const share = { text: <>Tap <strong>Share</strong></>, picture: <MenuRow text="Share" icon={mdiExportVariant} /> };
  const seen = <small>If you can already see <span className="inline-icon"><Icon path={mdiExportVariant} size={18} /></span>, tap that and skip step 2.</small>;
  switch (firstTapFrom(navigator.userAgent)) {
    case 'lines':
      return [{
        text: <>Tap the <strong>three lines</strong> next to the address {seen}</>,
        picture: <span className="browser-bar"><Icon path={mdiChevronLeft} /><Address><Target icon={LINES} /></Address><Icon path={mdiCheckboxMultipleBlankOutline} /></span>,
      }, share];
    case 'dots':
      return [{
        text: <>Tap the <strong>three dots</strong> next to the address {seen}</>,
        picture: <span className="browser-bar"><Icon path={mdiChevronLeft} /><Address /><Target icon={mdiDotsHorizontal} /></span>,
      }, share];
    case 'top':
      return [{ text: <>Tap <strong>Share</strong> next to the address</>, picture: <span className="browser-bar"><Address /><Target icon={mdiExportVariant} /></span> }];
    case 'menu':
      return [{ text: 'Open your browser’s menu', picture: <Bubble icon={mdiDotsHorizontal} /> }, share];
    case 'share':
      return [{
        text: <>Tap <strong>Share</strong> <small>Can’t see it? Scroll up a little and the buttons come back.</small></>,
        picture: (
          <span className="browser-bar spread">
            <Icon path={mdiChevronLeft} /><Icon path={mdiChevronRight} /><Target icon={mdiExportVariant} /><Icon path={mdiBookOpenOutline} /><Icon path={mdiCheckboxMultipleBlankOutline} />
          </span>
        ),
      }];
  }
}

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
  const toShare = stepsToShare();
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
          <p>A few taps, just this once.</p>
          <ol className="steps">
            {toShare.map((step, i) => <Step key={i} n={i + 1} {...step} />)}
            <Step n={toShare.length + 1} text={<>Scroll down and tap <strong>Add to Home Screen</strong> <small>Can’t find it? Tap <strong>View More</strong> first, if you see it.</small></>} picture={<MenuRow text="Add to Home Screen" icon={mdiPlusBoxOutline} />} />
            <Step n={toShare.length + 2} text={<>Tap <strong>Add</strong>, then open me from my new icon</>} picture={<img src="./apple-touch-icon.png" alt="" />} />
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
