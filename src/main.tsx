import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startOffline, watchForInstallOffer } from './device';
import { ErrorScreen } from './ErrorScreen';
import '@fontsource-variable/baloo-2';
import '@fontsource-variable/nunito';
import '@fontsource-variable/quicksand';
import { returned } from './google';
import { startLook } from './look';
import './styles.css';

startLook();
watchForInstallOffer();
// Not while finishing a Google login: a reload would lose it.
void startOffline(returned === null);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </StrictMode>,
);
