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
import { appendBootTime, getProfile, META, setMeta } from './db/repo';
import { setLocale, t } from './i18n';
import { registerServiceWorker, requestPersistentStorage, setPendingUpdate } from './lib/pwa';

/** Story 37: the inline shell in index.html goes as soon as React has something on screen. */
const clearBootShell = () => document.getElementById('boot')?.remove();

/** Story 37: when this module finished parsing — the end of the browser's share of a cold start. */
const parsedAt = performance.now();

async function boot() {
  const root = createRoot(document.getElementById('root')!);
  const mark = { shellMs: Math.round(parsedAt), dbMs: 0, profileMs: 0, renderMs: 0 };
  let last = parsedAt;
  const since = () => {
    const now = performance.now();
    const ms = Math.round(now - last);
    last = now;
    return ms;
  };
  try {
    await initDatabase();
    mark.dbMs = since();
    const profile = await getProfile();
    mark.profileMs = since();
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
  mark.renderMs = since();
  // One row per cold start, newest last, capped so backups stay small.
  void appendBootTime({ at: Date.now(), ...mark });
  requestPersistentStorage().then((state) => setMeta(META.storagePersisted, state));
  registerServiceWorker(setPendingUpdate);
}

void boot();
