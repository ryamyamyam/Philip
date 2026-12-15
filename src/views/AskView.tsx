import { Suspense, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DialogBar } from '../components/DialogBar';
import { GymCharacter } from '../components/GymCharacter';
import { Icon } from '../components/Icon';
import { loadBrief } from '../db/coachBrief';
import { addCoachMessage, addCoachNotes, addTm, clearCoachMessages } from '../db/repo';
import { useCoachMessages, useProfile, useTmHistory, useTrainingProgram, useWorkoutSessions } from '../hooks/useData';
import { loadProfileFrom, makeTextFixer } from '../lib/playbook/loadContext';
import { tmsForCycle } from '../lib/training/progress';
import { DEFAULT_BAR_SETUP } from '../lib/training/plates';
import type { StringKey } from '../i18n';
import { tp } from '../i18n/playbook';
import { t } from '../i18n';
import { askPrompt, parseAskReply, type SetTmProposal } from '../lib/coach/memory';
import { LIFTS } from '../lib/training/program';
import { fmtIn } from './workout/units';
import { takeAskDraft } from '../lib/coach/askDraft';
import { todayYmd } from '../lib/date';
import { useUI } from '../ui';
import { focusSettingsCard, openSettingsGroup } from '../lib/settingsGroups';
import { useCoachReady } from '../hooks/useCoach';
import ReplanButton from './goal/ReplanButton';
import { tl } from '../i18n/learn';
import '../i18n/lazyEn';
import { ti } from '../features/insights/chips';
import type { Period } from '../features/insights/chips';
import { lazyRetry } from '../lib/lazyRetry';
import { OutsideTag } from '../components/OutsideTag';

// Story 28 (D-051): weekly, monthly and long-term check-ins.
const InsightPanel = lazyRetry(() => import('../features/insights/InsightPanel'));

/**
 * Ask Philip (Story 9, `#/ask`): a chat outside any workout. Every question goes to Gemini with
 * Philip's brief (the whole history, notes and earlier chats), so he answers from real numbers.
 * Advice only: plan changes still come from a workout report, where each one is validated.
 */
export default function AskView() {
  const { navigate, openSheet } = useUI();
  const profile = useProfile();
  const messages = useCoachMessages();
  const sessions = useWorkoutSessions();
  const program = useTrainingProgram();
  const tmHistory = useTmHistory();
  // Story 29 (D-052, item 6): the same rule as coachReady().
  const ready = useCoachReady();
  const key = ready === 'cloud' || ready === 'device';
  // OBS-3037F2: a question handed over from another screen (e.g. after a weigh-in) pre-fills the box.
  const [text, setText] = useState(() => takeAskDraft() ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [period, setPeriod] = useState<Period | null>(null);
  // Story 29 (D-052, item 8): a starting training max Philip found in the message, waiting for Yes or No.
  const [proposals, setProposals] = useState<SetTmProposal[]>([]);
  const cycle = program?.currentCycle ?? 0;
  const tmsNow = tmsForCycle(tmHistory ?? [], cycle);
  // Same rule as the brief: only a started program lists lifts as "not set yet".
  const blank = program && cycle >= 1 ? LIFTS.filter((l) => tmsNow[l] == null) : [];
  const unit = program?.weightUnit ?? 'kg';
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages?.length, busy]);

  const send = async () => {
    const q = text.trim().slice(0, 1000);
    if (!key || !q || busy) return;
    const history = messages ?? [];
    await addCoachMessage({ from: 'me', text: q, at: Date.now() });
    setText('');
    setBusy(true);
    setError(false);
    try {
      // This chat goes in as its own history, so the brief leaves it out.
      const brief = await loadBrief(todayYmd(), { excludeAsk: true });
      const { coachJson } = await import('../services/coachAi');
      const { raw } = await coachJson(askPrompt(brief, history, q), { apiKey: profile?.geminiKey ?? null, model: profile?.geminiModel ?? null });
      const reply = parseAskReply(raw, { blank, question: q });
      if (!reply) throw new Error('bad reply');
      setProposals(reply.setTm);
      // Story 16 (PB-8.4): a load named in his answer passes the plausibility check too.
      const tms = tmsForCycle(tmHistory ?? [], program?.currentCycle ?? 0);
      const fix = makeTextFixer(loadProfileFrom(tms, profile?.weightKg ?? null), sessions ?? [], program?.weightUnit ?? 'kg', program?.bar ?? DEFAULT_BAR_SETUP, (id) => t(`exercise.${id}` as StringKey), tp('loads.correctedWord'));
      await addCoachMessage({ from: 'philip', text: fix(reply.message), at: Date.now(), ...(reply.outside ? { outside: true } : {}) });
      if (reply.remember.length) await addCoachNotes(reply.remember, { source: 'ask', sessionId: null });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="view view-ask">
      <header className="view-header view-header-back">
        <button type="button" className="icon-btn" onClick={() => navigate('home')} aria-label={t('ask.back')}>
          <Icon name="chevronLeft" />
        </button>
        <h1>{t('ask.title')}</h1>
      </header>
      <div className="stack">
        <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="cross-smug" framing="bust" scale={2} className="pm-dialog-portrait" />}>
          {key ? t('ask.intro') : t('ask.noKey')}
        </DialogBar>
        <ReplanButton />
        <div className="ex-actions ask-chips" data-testid="insight-chips">
          {(['week', 'month', 'long'] as const).map((p) => (
            <button key={p} type="button" className="btn btn-sm" aria-pressed={period === p} onClick={() => setPeriod(period === p ? null : p)}>
              {ti(`chip.${p}`)}
            </button>
          ))}
          {key && (
            <>
              <button type="button" className="btn btn-sm" onClick={() => setText(ti('chip.stallQ'))}>
                {ti('chip.stall')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setText(ti('chip.cycleQ'))}>
                {ti('chip.cycle')}
              </button>
            </>
          )}
          {key && (
            <button type="button" className="btn btn-sm" onClick={() => setText(tl('ask.chip.bulkCutQ'))}>
              {tl('ask.chip.bulkCut')}
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={() => openSheet({ kind: 'whyPlan' })}>
            {tl('ask.chip.why')}
          </button>
        </div>
        {period && (
          <Suspense fallback={null}>
            <InsightPanel
              period={period}
              apiKey={profile?.geminiKey ?? null}
              model={profile?.geminiModel ?? null}
              canAsk={!!key}
              unit={profile?.unitPrefs.weight === 'lb' ? 'lb' : 'kg'}
              onClose={() => setPeriod(null)}
            />
          </Suspense>
        )}
        <section className="card stack-sm" aria-labelledby="ask-h">
          <h2 id="ask-h" className="visually-hidden">
            {t('ask.title')}
          </h2>
          {messages && messages.length === 0 && <p className="small muted">{t('ask.empty')}</p>}
          {messages && messages.length > 0 && (
            <ol className="report-thread" aria-label={t('ask.thread')}>
              {messages.map((m) => (
                <li key={m.id} className={`report-msg${m.from === 'me' ? ' is-me' : ''}`}>
                  <span className="report-who">{m.from === 'me' ? t('report.me') : t('coach.speaker')}:</span> {m.text}
                  {m.outside && <OutsideTag />}
                </li>
              ))}
            </ol>
          )}
          {proposals.map((p) => (
            <div key={p.lift} className="card stack-sm" role="group" aria-label={t('ask.setTm', { lift: t(`exercise.${p.lift}` as StringKey), tm: fmtIn(p.tmKg, unit) })} data-testid="set-tm">
              <p>{t('ask.setTm', { lift: t(`exercise.${p.lift}` as StringKey), tm: fmtIn(p.tmKg, unit) })}</p>
              <p className="small muted num">{t('ask.setTmFrom', { set: `${fmtIn(p.kg, unit)} × ${p.reps}` })}</p>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setProposals((list) => list.filter((x) => x.lift !== p.lift));
                    void addTm({ lift: p.lift, tmKg: p.tmKg, effectiveCycle: Math.max(1, cycle), reason: 'setup' });
                  }}
                >
                  {t('ask.setTmYes')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setProposals((list) => list.filter((x) => x.lift !== p.lift))}>
                  {t('ask.setTmNo')}
                </button>
              </div>
            </div>
          ))}
          {busy && (
            <p className="small muted" role="status">
              {t('report.thinking')}
            </p>
          )}
          {error && (
            <p className="small" role="alert">
              {t('report.error')}
            </p>
          )}
          {key ? (
            <form
              className="stack-sm"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <label className="field">
                <span className="field-label">{t('ask.label')}</span>
                <textarea className="input" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-primary btn-block" disabled={busy || !text.trim()}>
                {t('report.send')}
              </button>
            </form>
          ) : (
            <button type="button" className="btn btn-block" onClick={() => {
              focusSettingsCard('brain');
              navigate('settings');
            }}>
              {t('ask.toSettings')}
            </button>
          )}
          <div ref={endRef} />
        </section>
        <p className="small muted">{t('ask.memoryNote')}</p>
        <div className="ex-actions">
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => {
              openSettingsGroup('settings-ai');
              navigate('settings');
            }}>
            {t('ask.manageMemory')}
          </button>
          {messages && messages.length > 0 && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setClearing(true)}>
              {t('ask.clear')}
            </button>
          )}
        </div>
      </div>
      {clearing && (
        <ConfirmDialog
          title={t('ask.clearTitle')}
          body={<p>{t('ask.clearBody')}</p>}
          confirmLabel={t('ask.clearConfirm')}
          destructive
          onConfirm={() => {
            setClearing(false);
            void clearCoachMessages();
          }}
          onCancel={() => setClearing(false)}
        />
      )}
    </div>
  );
}
