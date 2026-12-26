import { Suspense, useEffect, useId, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { db } from '../db/db';
import { META, setMeta, updateProfile } from '../db/repo';
import { useLastBackupAt, useMeta, useProfile, useTargetPlans, useTrainingProgram } from '../hooks/useData';
import { t } from '../i18n';
import {
  BackupError,
  checkBackup,
  deleteAllData,
  hasOwnData,
  parseBackup,
  restoreBackup,
  type ParsedBackup,
  type RestoreMode,
} from '../lib/backup';
import { stopRemindersForThisDevice } from '../features/notifications/reminders';
import { exportBackupNow } from '../lib/exportBackupNow';
import { fmtDateTime, fmtG, fmtKcal } from '../lib/format';
import { todayYmd } from '../lib/date';
import { planForDate } from '../lib/nutrition';
import { useUI } from '../ui';
import { EXTRA_IDS, useExtras } from '../features/extras/flags';
import { daysSinceBackup } from '../lib/backupHealth';
import { t37, type S37Key } from '../i18n/s37';
import { CollapsibleGroup as SettingsGroup } from '../components/CollapsibleGroup';
import { TrainingSettings } from './TrainingSettings';
import { MemorySettings } from './MemorySettings';
import { CloudSettings } from './goal/CloudSettings';
import { formatMb, isStandalone, requestPersistentStorage, storageUsedBytes, type PersistState } from '../lib/pwa';
import { type BackupContents } from '../lib/backupRead';
import { bootTotal, medianTotal, readBootRows, slowestStage } from '../lib/bootTime';
import { historyCsv, historyCsvName } from '../lib/historyCsv';
import { AnalysisError } from '../services/foodAnalysis';
import { openQaFeedback } from '../modules/qa-feedback';
import { DEFAULT_GEMINI_MODEL, listGeminiModels, normalizeModel, SUGGESTED_GEMINI_MODELS, testGeminiKey } from '../services/foodAnalysis/gemini';
import '../i18n/lazyEn';
import { lazyRetry } from '../lib/lazyRetry';
import { useCoachReady } from '../hooks/useCoach';
import { takeSettingsFocus } from '../lib/settingsGroups';

// Story 28 (D-051): the extra-feature switches.
const ExtrasSettings = lazyRetry(() => import('../features/extras/ExtrasSettings'));
/** Story 32 (D-055): Import past training (CSV), lazy. */
const ImportHistory = lazyRetry(() => import('../features/history-import/ImportHistory'));
// Story 36 (OBS-1F810A): past body readings, pasted as text.
const ImportBody = lazyRetry(() => import('../features/body-import/ImportBody'));

/**
 * OBS-46BCAD: Settings in a handful of blocks instead of ten, every one a collapsible group closed
 * until tapped: Meal log (daily nutrition targets) · Workout · Philip & AI (brain, photo analysis,
 * memory) · Units, help & feedback · Your data (backup, delete all). Open groups stay open while the
 * app is running. Story 33 (owner, 2026-12-21): the brain and the targets moved into their groups
 * and Training became Workout.
 */
export default function SettingsView() {
  /**
   * Story 40 (0.40.1): each group carries a live line, so a closed group still answers its own
   * question -- every group is closed until tapped (OBS-46BCAD), which made finding anything a
   * guess. All of these read queries the screen already loads; none opens a lazy chunk.
   */
  const plans = useTargetPlans();
  const profile = useProfile();
  const program = useTrainingProgram();
  const extras = useExtras();
  const ready = useCoachReady();
  const lastBackup = useLastBackupAt();
  const current = plans ? planForDate(plans, todayYmd()) : null;
  const on = EXTRA_IDS.filter((id) => extras[id]).length;
  const days = program?.trainingDays?.length ?? null;
  const since = daysSinceBackup(lastBackup ?? null, Date.now());
  const units = profile?.unitPrefs;
  return (
    <div className="view view-settings">
      <header className="view-header">
        <h1>{t('settings.title')}</h1>
      </header>
      <div className="stack">
        {/* Story 40: the master switch for six screens' worth of surface, so it comes first. */}
        <SettingsGroup
          id="settings-extras"
          title={t('settings.group.extras')}
          summary={on > 0 ? t('settings.sum.extras', { n: on, of: EXTRA_IDS.length }) : t('settings.sum.extrasNone')}
        >
          <Suspense fallback={null}>
            <ExtrasSettings bare />
          </Suspense>
        </SettingsGroup>
        <SettingsGroup
          id="settings-meals"
          title={t('settings.group.meals')}
          summary={current ? t('settings.sum.meals', { kcal: fmtKcal(current.calories) }) : t('settings.sum.none')}
        >
          <TargetsLink />
        </SettingsGroup>
        <SettingsGroup
          id="settings-training"
          title={t('training.title')}
          summary={program ? (days !== null ? t('settings.sum.training', { n: days }) : t('settings.sum.trainingOn')) : t('settings.sum.trainingNone')}
        >
          <TrainingSettings />
        </SettingsGroup>
        <SettingsGroup
          id="settings-ai"
          title={t('settings.group.ai')}
          summary={ready ? t(ready === 'cloud' ? 'settings.sum.aiCloud' : ready === 'device' ? 'settings.sum.aiDevice' : 'settings.sum.aiOff') : null}
        >
          <BrainCard />
          <section className="stack-sm settings-sub" aria-labelledby="photo-h">
            <h3 id="photo-h">{t('settings.photoTitle')}</h3>
            <p className="small">{t('settings.photoNote')}</p>
          </section>
          <MemorySettings />
          <WhyStuckLink />
        </SettingsGroup>
        <SettingsGroup
          id="settings-app"
          title={t('settings.group.app')}
          summary={units ? t('settings.sum.units', { weight: units.weight, height: units.height === 'in' ? 'ft / in' : 'cm' }) : null}
        >
          <UnitsSection />
        </SettingsGroup>
        {/* Story 40: split out of App, which held units, the tutorial and QA under one meaningless word. */}
        <SettingsGroup id="settings-help" title={t('settings.group.help')}>
          <HelpSection />
          <QaSection />
        </SettingsGroup>
        <SettingsGroup
          id="settings-data"
          title={t('settings.data')}
          summary={lastBackup ? (since !== null && since > 0 ? t('settings.sum.backupDays', { n: since }) : t('settings.sum.backupToday')) : t('settings.sum.backupNever')}
        >
          <DataSection />
          <DangerSection />
        </SettingsGroup>
        <p className="subtle">{t('settings.about')}</p>
        <p className="subtle">{t('settings.version', { version: __APP_VERSION__ })}</p>
      </div>
    </div>
  );
}

/* ---------------- Philip's brain (Story 29, D-052 item 6) ---------------- */

/** The cloud pairing and the key on this phone in one card, with one status line. */
function BrainCard() {
  const ready = useCoachReady();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    // Landing from a "Philip needs a key" message: bring the card into view.
    if (takeSettingsFocus() === 'brain') ref.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  return (
    <section ref={ref} id="settings-brain" className="stack-sm settings-sub" aria-labelledby="brain-h">
      <h3 id="brain-h">{t('brain.title')}</h3>
      <p className="num" role="status" data-testid="brain-status">
        {ready ? t(ready === 'cloud' ? 'brain.cloud' : ready === 'device' ? 'brain.device' : 'brain.off') : ''}
      </p>
      <p className="small muted">{t('brain.hint')}</p>
      <CloudSettings />
      <GeminiSection />
    </section>
  );
}

/* ---------------- Targets (Story 3: moved here from Progress) ---------------- */

function TargetsLink() {
  const { navigate } = useUI();
  const plans = useTargetPlans();
  const current = plans ? planForDate(plans, todayYmd()) : null;
  return (
    <section className="stack-sm settings-sub" aria-labelledby="targets-h">
      <h3 id="targets-h">{t('targets.pageTitle')}</h3>
      <p className="subtle num">
        {current
          ? t('settings.targetsSummary', { kcal: fmtKcal(current.calories), p: fmtG(current.proteinG), f: fmtG(current.fatG), c: fmtG(current.carbsG) })
          : t('targets.none')}
      </p>
      <button type="button" className="btn btn-secondary btn-block" onClick={() => navigate('targets')}>
        {t('settings.targetsOpen')}
      </button>
    </section>
  );
}

/* ---------------- Backup & restore ---------------- */

/**
 * Story 40 (0.40.1): three tiers instead of thirteen flat controls. Backing up and restoring are always
 * here; bringing past data in is its own block; the checks and numbers sit behind the `diagnostics`
 * switch, because reading them is a once-in-a-while job and they crowded out the two that matter.
 * One component still owns them all, because the verify tier reads the JSON the export tier just wrote.
 */
function DataSection() {
  const toast = useToast();
  const extras = useExtras();
  const profileUnit = useProfile()?.unitPrefs.weight ?? 'kg';
  const lastBackup = useLastBackupAt();
  const persisted = useMeta<PersistState>(META.storagePersisted);
  const [usedBytes, setUsedBytes] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    void storageUsedBytes().then((b) => alive && setUsedBytes(b));
    return () => {
      alive = false;
    };
  }, []);
  /** Story 40: asked inside the export confirmation now, not standing next to the button. */
  const [includeKey, setIncludeKey] = useState(false);
  const [askExport, setAskExport] = useState(false);
  // Story 37 (Part A): the last file's own contents, read back, and a retry when the browser refused.
  const [checked, setChecked] = useState<BackupContents | 'bad' | 'none' | null>(null);
  // Story 38: what the last export held, recorded when it was written, so a reload does not lose the check.
  const storedCheck = useMeta<BackupContents>(META.lastBackupCheck);
  const [lastJson, setLastJson] = useState<string | null>(null);
  const [retry, setRetry] = useState<PersistState | null>(null);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportBackup = async () => {
    setError(null);
    setAskExport(false);
    // Story 38: the making of the file lives in `exportBackupNow`, so Home's warning can do it too.
    const { json, status } = await exportBackupNow({ includeApiKey: includeKey, shareTitle: t('backup.shareTitle') });
    setLastJson(json);
    setChecked(null);
    if (status === 'cancelled') return;
    toast(t('backup.exported'));
  };

  /** Story 37 (A4): the whole record as CSV, shared the same way the backup is. */
  const exportHistoryCsv = async () => {
    const [weights, sessions] = await Promise.all([db.weightEntries.toArray(), db.workoutSessions.toArray()]);
    const file = new File([historyCsv({ weights, sessions })], historyCsvName(), { type: 'text/csv' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: t('backup.shareTitle') });
        return;
      } catch {
        /* fall through to a download */
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const onFile = async (f: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!f) return;
    setError(null);
    let text: string;
    try {
      text = await f.text();
    } catch {
      setError(t('backup.error.read'));
      return;
    }
    try {
      setPending(parseBackup(text));
    } catch (e) {
      if (e instanceof BackupError) {
        setError(
          e.code === 'version'
            ? t('backup.error.version', { version: e.version ?? '?' })
            : e.code === 'invalid'
              ? t('backup.error.invalid', { detail: e.detail })
              : t(`backup.error.${e.code}`),
        );
      } else setError(t('backup.error.read'));
    }
  };

  return (
    <>
      {/* Tier 1: the two things this screen is for. */}
      <section className="stack settings-sub" aria-labelledby="data-h">
        <h3 id="data-h">{t('settings.backup')}</h3>
        <p className="small muted">{t('settings.dataNote')}</p>
        <p className="small">
          {lastBackup ? t('settings.lastBackup', { date: fmtDateTime(lastBackup) }) : t('settings.neverBackedUp')}
        </p>
        <button type="button" className="btn btn-primary btn-block" onClick={() => setAskExport(true)}>
          <Icon name="download" /> {t('settings.export')}
        </button>
        <p className="small muted">{t37('data.backupNote')}</p>
        <label className="btn btn-secondary btn-block">
          <Icon name="upload" /> {t('settings.import')}
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </label>
        {error && (
          <div className="banner banner-danger" role="alert">
            <Icon name="warning" />
            <span>{error}</span>
          </div>
        )}
        {/* Plain text: this writes a file holding everything (D-020). */}
        {askExport && (
          <ConfirmDialog
            title={t('settings.export')}
            confirmLabel={t('settings.export')}
            onCancel={() => setAskExport(false)}
            onConfirm={() => void exportBackup()}
            body={
              <>
                <p>{t('settings.exportBody')}</p>
                <label className="checkbox-row small">
                  <input type="checkbox" checked={includeKey} onChange={(e) => setIncludeKey(e.target.checked)} data-testid="export-include-key" />
                  <span>{t('settings.exportIncludeKey')}</span>
                </label>
              </>
            }
          />
        )}
        {pending && <RestoreDialog parsed={pending} onClose={() => setPending(null)} onError={setError} />}
      </section>

      {/* Tier 2: bringing a past record in is a different job from keeping this one safe. */}
      <section className="stack settings-sub" aria-labelledby="import-past-h">
        <h3 id="import-past-h">{t('settings.importPast')}</h3>
        <Suspense fallback={null}>
          <ImportHistory unit={profileUnit} />
          <ImportBody />
        </Suspense>
      </section>

      {/* Tier 3: the checks and the numbers, behind the switch. */}
      {extras.diagnostics && (
        <section className="stack settings-sub" aria-labelledby="data-checks-h">
          <h3 id="data-checks-h">{t('settings.dataChecks')}</h3>
          {/* Story 37 (Part A): read the file back, so he can see the history is really in it. */}
          <button type="button" className="btn btn-sm" data-testid="verify-backup" onClick={() => setChecked(lastJson !== null ? (() => { const r = checkBackup(lastJson); return 'error' in r ? 'bad' : r; })() : (storedCheck ?? 'none'))}>
            {t37('data.verify')}
          </button>
          {checked === 'none' && <p className="small muted">{t37('data.verifyNone')}</p>}
          {checked === 'bad' && <p className="small field-error" role="alert">{t37('data.verifyBad')}</p>}
          {/* Story 39 (S-A1): a readable file import would still refuse is not a healthy backup. */}
          {checked !== null && checked !== 'bad' && checked !== 'none' && checked.refused && (
            <p className="small field-error" role="alert">{t37('data.verifyRefused', { reason: checked.refused })}</p>
          )}
          {checked !== null && checked !== 'bad' && checked !== 'none' && (
            <>
              <p className="small num" data-testid="verify-result">
                {t37('data.verified', {
                  rows: checked.tables.reduce((n, x) => n + x.rows, 0),
                  tables: checked.tables.length,
                  from: checked.from ?? '-',
                  to: checked.to ?? '-',
                  schema: checked.schemaVersion ?? '-',
                })}
              </p>
              {checked.missing.length > 0 && (
                <p className="small field-error" role="alert">{t37('data.verifyMissing', { sections: checked.missing.join(', ') })}</p>
              )}
              {lastJson === null && <p className="small muted">{t37('data.verifyStale')}</p>}
              {checked.newerFields.length > 0 && <p className="small muted">{t37('data.verifiedFields', { fields: checked.newerFields.join(', ') })}</p>}
            </>
          )}
          <button type="button" className="btn btn-sm" data-testid="export-history-csv" onClick={() => void exportHistoryCsv()}>
            {t37('data.csv')}
          </button>
          <p className="small muted">{t37('data.csvNote')}</p>
          <p className="subtle">
            {persisted === 'granted'
              ? t('settings.storagePersisted')
              : persisted === 'denied'
                ? t('settings.storageNotPersisted')
                : t('settings.storageUnknown')}
          </p>
          {usedBytes !== null && <p className="subtle num">{t('settings.storageUsed', { mb: formatMb(usedBytes) })}</p>}
          {persisted !== 'granted' && (
            <>
              <button type="button" className="btn btn-sm" data-testid="persist-retry" onClick={() => void requestPersistentStorage().then((v) => { setRetry(v); void setMeta(META.storagePersisted, v); })}>
                {t37('data.retry')}
              </button>
              {retry !== null && <p className="small">{t37(retry === 'granted' ? 'data.retryOk' : 'data.retryNo')}</p>}
            </>
          )}
          <BootTimes />
          {!isStandalone() && <p className="subtle">{t('install.body')}</p>}
        </section>
      )}
    </>
  );
}

function RestoreDialog({ parsed, onClose, onError }: { parsed: ParsedBackup; onClose: () => void; onError: (m: string) => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [localCount, setLocalCount] = useState<number | null>(null);
  /**
   * Story 39 (S-A4): null while it is being worked out, so the choice never flickers. `false` means this
   * phone holds nothing of its own, and then there is no Merge-or-Replace question worth asking: merging
   * into an empty phone used to leave the profile blank and the program untouched.
   */
  const [own, setOwn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const d = parsed.file.data;
  useEffect(() => {
    void db.foodEntries.count().then(setLocalCount);
    void hasOwnData(db).then(setOwn);
  }, []);
  const workouts = d.training?.sessions.length ?? 0;
  const weights = d.weightEntries.length;
  const dates = [...d.weightEntries.map((w) => w.date), ...(d.training?.sessions ?? []).map((s) => s.date)].sort();
  const fresh = own === false;
  const exportedMs = Date.parse(parsed.file.exportedAt);
  const exported = Number.isFinite(exportedMs) ? fmtDateTime(exportedMs) : '?';

  const run = async () => {
    setBusy(true);
    try {
      // Story 39 (S-A4): nothing of his own here, so "Restore everything" puts the file back as it was.
      const s = await restoreBackup(db, parsed.file, fresh ? 'replace' : mode);
      toast(t('backup.restored', { entries: s.entriesAdded + s.entriesUpdated, workouts: s.sessionsAdded, weights: s.weightsAdded }));
      if (s.openSkipped > 0) toast(t('backup.openSkipped'));
      onClose();
    } catch {
      onError(t('backup.error.write'));
      onClose();
    }
  };

  return (
    <ConfirmDialog
      title={t('backup.restoreTitle')}
      confirmLabel={fresh ? t('backup.restoreAll') : t('backup.confirmRestore')}
      destructive={!fresh && mode === 'replace'}
      confirmDisabled={busy}
      onCancel={onClose}
      onConfirm={() => void run()}
      body={
        <>
          <p>{t('backup.fileSummary', { date: exported, entries: d.foodEntries.length, plans: d.targetPlans.length, foods: d.savedFoods.length })}</p>
          {/* Story 39 (S-B7): the workouts and weigh-ins, with the span they cover. */}
          <p>
            {workouts + weights > 0
              ? t('backup.fileTraining', { workouts, weights, from: dates[0] ?? '?', to: dates[dates.length - 1] ?? '?' })
              : t('backup.fileTrainingNone')}
          </p>
          {parsed.duplicatesSkipped > 0 && <p>{t('backup.duplicates', { count: parsed.duplicatesSkipped })}</p>}
          {fresh && <p>{t('backup.restoreAllHint')}</p>}
          {!fresh && (
            <>
              <p>
                <strong>{t('backup.mode')}</strong>
              </p>
              <div className="segmented" role="radiogroup" aria-label={t('backup.mode')}>
                {(['merge', 'replace'] as const).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
                    {m === 'merge' ? t('backup.modeMerge') : t('backup.modeReplace')}
                  </button>
                ))}
              </div>
              <p>{mode === 'merge' ? t('backup.modeMergeHint') : t('backup.modeReplaceHint')}</p>
            </>
          )}
          {!fresh && mode === 'replace' && localCount != null && localCount > 0 && (
            <div className="banner banner-danger">
              <Icon name="warning" />
              <span>{t('backup.replaceWarning', { entries: localCount })}</span>
            </div>
          )}
        </>
      }
    />
  );
}

/* ---------------- Gemini ---------------- */

function GeminiSection() {
  const profile = useProfile();
  const toast = useToast();
  const keyId = useId();
  const modelId = useId();
  const listId = useId();
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [models, setModels] = useState<string[]>(SUGGESTED_GEMINI_MODELS);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (profile && !loaded.current) {
      loaded.current = true;
      // Don't overwrite what was typed before the profile finished loading (seen in WebKit).
      setKey((k) => k || (profile.geminiKey ?? ''));
      setModel((m) => m || (profile.geminiModel ?? DEFAULT_GEMINI_MODEL));
    }
  }, [profile]);

  const errMsg = (e: unknown, m: string) =>
    e instanceof AnalysisError ? t(`gemini.error.${e.code}`, { model: m }) : t('error.generic');

  const save = async () => {
    const m = normalizeModel(model);
    setModel(m);
    await updateProfile({ geminiKey: key.trim() || null, geminiModel: m });
    toast(t('settings.geminiSaved'));
  };

  const test = async () => {
    const m = normalizeModel(model);
    setBusy(true);
    setStatus(null);
    try {
      await testGeminiKey(key.trim(), m);
      await updateProfile({ geminiKey: key.trim() || null, geminiModel: m });
      setStatus({ ok: true, msg: t('settings.geminiTestOk', { model: m }) });
      listGeminiModels(key.trim())
        .then((list) => list.length && setModels(list))
        .catch(() => undefined);
    } catch (e) {
      setStatus({ ok: false, msg: errMsg(e, m) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="stack settings-sub" aria-labelledby="gem-h">
      <h3 id="gem-h">{t('settings.gemini')}</h3>
      <div className="field">
        <label className="field-label" htmlFor={keyId}>
          {t('settings.geminiKey')}
        </label>
        <input
          id={keyId}
          className="input"
          type="password"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <span className="field-hint">{t('settings.geminiKeyHint')}</span>
      </div>
      <div className="field">
        <label className="field-label" htmlFor={modelId}>
          {t('settings.geminiModel')}
        </label>
        <input
          id={modelId}
          className="input"
          list={listId}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={model}
          onChange={(e) => setModel(e.target.value)}
        />
        <datalist id={listId}>
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <span className="field-hint">{t('settings.geminiModelHint')}</span>
      </div>
      <div className="row-wrap">
        <button type="button" className="btn btn-primary" onClick={() => void save()}>
          {t('common.save')}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void test()} disabled={busy || !key.trim()}>
          {t('settings.geminiTest')}
        </button>
        {profile?.geminiKey && (
          <button
            type="button"
            className="btn btn-danger-ghost"
            onClick={() => {
              setKey('');
              void updateProfile({ geminiKey: null });
            }}
          >
            {t('settings.geminiRemove')}
          </button>
        )}
      </div>
      {status && (
        <div className={`banner ${status.ok ? 'banner-success' : 'banner-danger'}`} role="status">
          <Icon name={status.ok ? 'check' : 'warning'} />
          <span>{status.msg}</span>
        </div>
      )}
      <p className="subtle">{t('settings.geminiPrivacy')}</p>
    </section>
  );
}

/* ---------------- Units ---------------- */

function UnitsSection() {
  const profile = useProfile();
  if (!profile) return null;
  const u = profile.unitPrefs;
  return (
    <section className="stack settings-sub" aria-labelledby="units-h">
      <h3 id="units-h">{t('settings.units')}</h3>
      {/* Story 40 (0.40.1): kg/lb has one control, the always-visible QuickBar switch (Story 31). */}
      <p className="small muted">{t('settings.unitWeightNote', { unit: u.weight })}</p>
      <div className="field">
        <span className="field-label">{t('settings.unitHeight')}</span>
        <div className="segmented" role="radiogroup" aria-label={t('settings.unitHeight')}>
          {(['in', 'cm'] as const).map((h) => (
            <button key={h} type="button" role="radio" aria-checked={u.height === h} onClick={() => void updateProfile({ unitPrefs: { ...u, height: h } })}>
              {h === 'in' ? 'ft / in' : 'cm'}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Help (T-010) ---------------- */

function HelpSection() {
  const { navigate } = useUI();
  // Clearing the flag makes App show Philip's tour again; it starts on Home.
  const replay = () => {
    void setMeta(META.tutorialStep, null)
      .then(() => setMeta(META.tutorialFocus, null))
      .then(() => setMeta(META.tutorialSeenAt, null))
      .then(() => navigate('home'));
  };
  return (
    <section className="stack settings-sub" aria-labelledby="help-h">
      <h3 id="help-h">{t('settings.help')}</h3>
      <ul className="list list-inset">
        <li className="list-item">
          <button type="button" className="list-button" onClick={replay} data-testid="replay-tutorial">
            <span className="list-title">{t('settings.replayTutorial')}</span>
            <Icon name="chevronRight" />
          </button>
        </li>
      </ul>
    </section>
  );
}

/* ---------------- QA & Feedback ---------------- */

function QaSection() {
  return (
    <section className="stack settings-sub" aria-labelledby="qa-h">
      <h3 id="qa-h">{t('settings.qa')}</h3>
      <p className="small muted">{t('settings.qaNote')}</p>
      {/* One row per destination (iOS settings pattern) instead of three wrapping buttons. OBS-A09A21 adds Archived. */}
      <ul className="list list-inset">
        {(
          [
            ['capture', 'settings.qaCapture'],
            ['inbox', 'settings.qaInbox'],
            ['archived', 'settings.qaArchived'],
          ] as const
        ).map(([view, key]) => (
          <li key={view} className="list-item">
            <button type="button" className="list-button" onClick={() => openQaFeedback(view)}>
              <span className="list-title">{t(key)}</span>
              <Icon name="chevronRight" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------- Danger zone ---------------- */

function DangerSection() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const confirmWord = t('settings.deleteAllConfirmWord');
  const inputId = useId();
  return (
    <section className="stack settings-sub" aria-labelledby="danger-h">
      <h3 id="danger-h">{t('settings.danger')}</h3>
      <button type="button" className="btn btn-danger-ghost btn-block" onClick={() => setOpen(true)}>
        <Icon name="trash" /> {t('settings.deleteAll')}
      </button>
      {open && (
        <ConfirmDialog
          title={t('settings.deleteAll')}
          confirmLabel={t('common.delete')}
          destructive
          confirmDisabled={typed.trim() !== confirmWord}
          onCancel={() => {
            setOpen(false);
            setTyped('');
          }}
          onConfirm={async () => {
            // Story 39 (S-B5): the Worker is told to forget this device first, while the subscription
            // naming it still exists. Offline this returns without doing anything and the delete goes on.
            await stopRemindersForThisDevice();
            await deleteAllData(db);
            setOpen(false);
            setTyped('');
            toast(t('settings.deleteAllDone'));
          }}
          body={
            <>
              <p>{t('settings.deleteAllBody')}</p>
              <label className="visually-hidden" htmlFor={inputId}>
                {confirmWord}
              </label>
              <input
                id={inputId}
                className="input"
                value={typed}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder={confirmWord}
                onChange={(e) => setTyped(e.target.value)}
              />
            </>
          }
        />
      )}
    </section>
  );
}

/* ---------------- Story 37 (D-060): the trace behind a stuck number ---------------- */

/** Behind Extra features, since most days he does not need it. The chart and the strength date link to it too. */
function WhyStuckLink() {
  const { openSheet } = useUI();
  const extras = useExtras();
  if (!extras.diagnostics) return null;
  return (
    <section className="stack-sm settings-sub" aria-labelledby="stuck-h">
      <h3 id="stuck-h">{t37('stuck.title')}</h3>
      <button type="button" className="btn btn-sm" onClick={() => openSheet({ kind: 'why', section: 'number' })} data-testid="open-why-stuck">
        {t37('stuck.open')}
      </button>
    </section>
  );
}

/* ---------------- Story 37: where a cold start's time goes ---------------- */

/** Numbers only, recorded by main.tsx. Reading them is what tells a slow open from a slow guess. */
function BootTimes() {
  const rows = readBootRows(useMeta<unknown>(META.bootTimes));
  if (rows.length === 0) return <p className="subtle">{t37('boot.none')}</p>;
  const last = rows[rows.length - 1]!;
  const ms = (v: number) => `${v} ms`;
  const worst = slowestStage(last);
  const mid = medianTotal(rows);
  return (
    <section className="stack-xs" data-testid="boot-times">
      <h3 className="small">{t37('boot.title')}</h3>
      {mid !== null && <p className="small num">{t37('boot.median', { total: ms(mid), n: rows.length })}</p>}
      <p className="small num">
        {t37('boot.split', { total: ms(bootTotal(last)), shell: ms(last.shellMs), db: ms(last.dbMs), profile: ms(last.profileMs), render: ms(last.renderMs) })}
      </p>
      <p className="small muted">{t37(`boot.worst.${worst.stage}` as S37Key)}</p>
    </section>
  );
}
