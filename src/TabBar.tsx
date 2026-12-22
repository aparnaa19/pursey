import { mdiCog, mdiFileUpload, mdiHome, mdiPlus } from '@mdi/js';
import { Icon } from './Icon';
import { monthOf, today } from './lib/dates';
import { paths, type Route } from './router';

export function TabBar({ current }: { current: Route['screen'] }) {
  const tabs = [
    { screen: 'home', label: 'Home', icon: mdiHome, path: paths.home(monthOf(today())) },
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
          </span>
          {tab.label}
        </a>
      ))}
    </nav>
  );
}
