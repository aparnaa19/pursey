import { useEffect, useState } from 'react';
import { hello } from './lib/hello';
import { getLook } from './look';
import { Purse } from './Purse';

/** The first thing she sees: the purse wakes up and catches some coins. A tap skips it. */
export function Opening({ onDone }: { onDone: () => void }) {
  const [stage, setStage] = useState<'asleep' | 'awake' | 'leaving'>('asleep');

  useEffect(() => {
    const wake = setTimeout(() => setStage((s) => (s === 'asleep' ? 'awake' : s)), 500);
    const end = setTimeout(() => setStage('leaving'), 2000);
    return () => {
      clearTimeout(wake);
      clearTimeout(end);
    };
  }, []);

  useEffect(() => {
    if (stage !== 'leaving') return;
    const timer = setTimeout(onDone, 250);
    return () => clearTimeout(timer);
  }, [stage, onDone]);

  return (
    <div className={`opening opening-${stage}`} onClick={() => setStage('leaving')}>
      <div className="opening-purse" aria-hidden="true">
        <i className="coin">₹</i>
        <i className="coin">₹</i>
        <i className="coin">₹</i>
        <Purse mood={stage === 'asleep' ? 'sleepy' : 'happy'} size={168} />
      </div>
      <p className="opening-name">Pursey</p>
      <p>{hello(getLook().name)}!</p>
    </div>
  );
}
