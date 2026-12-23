import { useState } from 'react';
import { cleanName, LONGEST_NAME } from './lib/hello';
import { changeLook, getLook } from './look';
import { Sheet } from './Sheet';

export function NameSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(getLook().name ?? '');
  return (
    <Sheet label="Your name" onClose={onClose}>
      <h2>What should I call you?</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          changeLook({ name: cleanName(name) }); // Left empty: greet without a name, and don't ask again.
          onClose();
        }}
      >
        <input
          className="password"
          aria-label="Your name"
          placeholder="Your name"
          autoComplete="given-name"
          autoFocus
          maxLength={LONGEST_NAME}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="button">Save</button>
        <button type="button" className="button button-plain" onClick={onClose}>Not now</button>
      </form>
    </Sheet>
  );
}
