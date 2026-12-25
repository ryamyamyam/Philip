import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import './styles/components.css';
import './styles/today.css';
import './styles/views.css';
import './styles/workout.css';
import './styles/qa-theme.css';
import { App } from './App';
import { initDatabase } from './db/db';
import { getProfile, META, setMeta } from './db/repo';
import { setLocale, t } from './i18n';
import { registerServiceWorker, requestPersistentStorage, setPendingUpdate } from './lib/pwa';

/** Story 37: the inline shell in index.html goes as soon as React has something on screen. */
const clearBootShell = () => document.getElementById('boot')?.remove();

async function boot() {
  const root = createRoot(document.getElementById('root')!);
  try {
    await initDatabase();
    const profile = await getProfile();
    setLocale(profile.locale);
  } catch (err) {
    clearBootShell();
    root.render(
      <div className="view">
        <div className="banner banner-danger" role="alert">
          {t('error.dbOpen')} ({String(err)})
        </div>
      </div>,
    );
    return;
  }
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  clearBootShell();
  requestPersistentStorage().then((state) => setMeta(META.storagePersisted, state));
  registerServiceWorker(setPendingUpdate);
}

void boot();
