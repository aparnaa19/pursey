import { useEffect, useState } from 'react';
import { Purse } from './Purse';

/** Shown instead of an empty screen when the phone takes unusually long to open what is saved. */
export function Slow() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  if (!slow) return null;
  return (
    <div className="blank" role="status">
      <Purse mood="sleepy" />
      <h2>This is taking a while</h2>
      <p>Your payments are still saved. If Pursey is also open in another tab, close that one.</p>
      <button className="button" onClick={() => location.reload()}>Open again</button>
    </div>
  );
}
