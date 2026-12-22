import { mdiArrowLeft } from '@mdi/js';
import { useState } from 'react';
import { Icon } from '../Icon';
import { longDateLabel } from '../lib/dates';
import { isRate, RATE_DATE, SYMBOLS, USUAL_RATE } from '../lib/money';
import { changeLook, useLook } from '../look';
import { goBack } from '../router';

/** Show everything in rupees or in dollars, and at what rate. */
export function CurrencyScreen() {
  const look = useLook();
  const rate = look.rate ?? USUAL_RATE;
  const [text, setText] = useState(String(rate));

  function type(value: string) {
    setText(value);
    const next = Number(value.replace(',', '.'));
    if (isRate(next)) changeLook({ rate: next === USUAL_RATE ? undefined : next });
  }

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Currency</h1>
      </header>
      <section className="card">
        <fieldset className="setting">
          <legend>Show my money in</legend>
          <div className="segments">
            {(['inr', 'usd'] as const).map((c) => (
              <label key={c}>
                <input
                  type="radio"
                  name="currency"
                  checked={(look.currency ?? 'inr') === c}
                  onChange={() => changeLook({ currency: c === 'usd' ? c : undefined })}
                />
                <span>{SYMBOLS[c]} {c === 'inr' ? 'Rupees' : 'Dollars'}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <label className="line-input">
        <span>$1 = ₹</span>
        <input
          aria-label="Rupees for one dollar"
          inputMode="decimal"
          autoComplete="off"
          maxLength={8}
          value={text}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setText(String(rate))}
        />
      </label>
      <p className="soon">
        {look.rate ? 'This is your own rate.' : `This is the rate from ${longDateLabel(RATE_DATE)}.`} It doesn’t change by itself, so type a new one whenever you like.
      </p>
      {look.rate && (
        <button className="button button-plain" onClick={() => type(String(USUAL_RATE))}>
          Go back to {USUAL_RATE}
        </button>
      )}
    </main>
  );
}
