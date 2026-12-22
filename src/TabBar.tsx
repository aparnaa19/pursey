import { mdiCog, mdiFileUpload, mdiHome, mdiPlus } from '@mdi/js';
import { useNeedsBackup } from './BackupReminder';
import { Icon } from './Icon';
import { paths, type Route } from './router';

export function TabBar({ current }: { current: Route['screen'] }) {
  const needsBackup = useNeedsBackup();
  const tabs = [
    { screen: 'home', label: 'Home', icon: mdiHome, path: paths.home() },
    { screen: 'cash', label: 'Add cash', icon: mdiPlus, path: paths.cash() },
    { screen: 'upload', label: 'Upload', icon: mdiFileUpload, path: paths.upload },
    { screen: 'settings', label: 'Settings', icon: mdiCog, path: paths.settings },
  ] as const;

  return (
    <nav className="tabs" aria-label="Main menu">
      {tabs.map((tab) => (
        <a
          key={tab.screen}
          href={tab.path}
          className={tab.screen === 'cash' ? 'tab tab-add' : 'tab'}
          aria-current={tab.screen === current ? 'page' : undefined}
        >
          <span className="tab-icon">
            <Icon path={tab.icon} size={22} />
            {tab.screen === 'settings' && needsBackup && <i className="dot" />}
          </span>
          {tab.label}
          {tab.screen === 'settings' && needsBackup && <span className="visually-hidden">, changes to back up</span>}
        </a>
      ))}
    </nav>
  );
}
