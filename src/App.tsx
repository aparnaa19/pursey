import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { finish, useAccount } from './account';
import { refreshSaved } from './choices';
import { db } from './db';
import { installed, phone } from './device';
import { returned } from './google';
import { SavedCategories } from './Icon';
import { Opening } from './Opening';
import { Purse } from './Purse';
import { goBack, paths, replaceWith, useRoute } from './router';
import { AskScreen } from './screens/AskScreen';
import { BackupScreen } from './screens/BackupScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { CashScreen } from './screens/CashScreen';
import { CategoriesScreen } from './screens/CategoriesScreen';
import { CategoryScreen } from './screens/CategoryScreen';
import { ChooseScreen } from './screens/ChooseScreen';
import { Home } from './screens/Home';
import { InstallScreen } from './screens/InstallScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MoneyScreen } from './screens/MoneyScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AppearanceScreen } from './screens/AppearanceScreen';
import { KindScreen } from './screens/KindScreen';
import { UploadScreen } from './screens/UploadScreen';
import { Slow } from './Slow';
import { startAutoSave } from './sync';
import { TabBar } from './TabBar';

let finishing: Promise<string> | null = null;

export function App() {
  const route = useRoute();
  const { loggedIn, tryWithout } = useAccount();
  const goHome = () => replaceWith(paths.home());
  const [message, setMessage] = useState('');
  const [opening, setOpening] = useState(returned === null);
  const [returning, setReturning] = useState(returned !== null && returned.purpose !== 'save'); // Saving can finish while she uses the app.
  const [inBrowser, setInBrowser] = useState(installed || phone === null || returned !== null);
  const opened = useCallback(() => setOpening(false), []);
  const categories = useLiveQuery(() => db.categories.toArray());
  const byId = useMemo(() => new Map(categories?.map((c) => [c.id, c])), [categories]);

  useEffect(() => {
    // Only a tidy-up: if it fails, everything saved is still there and usable.
    refreshSaved().catch(() => {});
  }, []);

  useEffect(startAutoSave, []);

  useEffect(() => {
    if (!returned) return;
    finishing ??= finish(returned);
    void finishing.then((text) => {
      setMessage(text);
      setReturning(false);
    });
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3000 + message.length * 30);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <SavedCategories.Provider value={byId}>
    {loggedIn === false && !returning && !inBrowser && <InstallScreen onStay={() => setInBrowser(true)} />}
    {loggedIn === false && !returning && inBrowser && (
      <LoginScreen
        startProblem={returned ? message : ''}
        onLoggedIn={(text) => {
          setMessage(text);
          goHome();
        }}
        onTry={() => {
          tryWithout(true);
          goHome();
        }}
      />
    )}
    {returning && (
      <main className="opening login" role="status">
        <Purse mood="happy" size={150} />
        <p className="opening-name">One moment…</p>
      </main>
    )}
    {loggedIn === undefined && !returning && !opening && <main className="app"><Slow /></main>}
    {loggedIn && !returning && <div className="app" inert={opening}>
      {route.screen === 'home' && <Home month={route.month} />}
      {route.screen === 'upload' && <UploadScreen />}
      {route.screen === 'settings' && <SettingsScreen onTryingOver={() => tryWithout(false)} />}
      {route.screen === 'money' && <MoneyScreen what={route.what} month={route.month} />}
      {route.screen === 'category' && (
        <CategoryScreen month={route.month} categoryId={route.categoryId} />
      )}
      {route.screen === 'ask' && <AskScreen />}
      {route.screen === 'categories' && <CategoriesScreen />}
      {route.screen === 'backup' && <BackupScreen />}
      {route.screen === 'appearance' && <AppearanceScreen />}
      {route.screen === 'kind' && <KindScreen month={route.month} kind={route.kind} />}
      {route.screen === 'choose' && <ChooseScreen />}
      {route.screen === 'calendar' && <CalendarScreen month={route.month} day={route.day} />}
      {route.screen === 'cash' && (
        <CashScreen
          key={route.id ?? (route.credit ? 'credit' : 'new')}
          credit={route.credit === true}
          id={route.id}
          startDate={route.date}
          onDone={(text) => {
            setMessage(text);
            // Changing an entry, or adding from the calendar, returns to where she was.
            if (!location.hash.startsWith(paths.cash())) return; // She has already gone somewhere else.
            if (route.id || route.date || route.credit) goBack();
            else goHome();
          }}
        />
      )}
      {(route.screen === 'home' || route.screen === 'upload' || route.screen === 'settings') && (
        <TabBar current={route.screen} />
      )}
      <div className="toast-area" role="status">
        {message && <div className="toast">{message}</div>}
      </div>
    </div>}
    {opening && <Opening onDone={opened} />}
    </SavedCategories.Provider>
  );
}
