import { mdiArrowLeft } from '@mdi/js';
import { Icon } from '../Icon';
import { changeLook, FONTS, MODES, THEMES, useLook } from '../look';
import { goBack } from '../router';

export function AppearanceScreen() {
  const look = useLook();
  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Appearance</h1>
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
    </main>
  );
}
