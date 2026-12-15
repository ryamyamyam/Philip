/**
 * Story 28 (D-051): one check-in (week, month or long-term) in Talk to Philip (lazy). The numbers show at
 * once from the app; "Get Philip's take" sends them (body data only when sharing is on) to Gemini, and
 * his write-up lands in the chat below with three things for next week. No key: copy for Claude.
 */
import { useEffect, useState } from 'react';
import { StatPanel } from '../../components/StatPanel';
import { StatRow } from '../../components/StatRow';
import { useToast } from '../../components/Toast';
import { loadBrief } from '../../db/coachBrief';
import { addCoachMessage } from '../../db/repo';
import { t, type StringKey } from '../../i18n';
import { todayYmd } from '../../lib/date';
import { fmtDate, fmtNum } from '../../lib/format';
import { KG_PER_LB } from '../../lib/numbers';
import ReplanButton from '../../views/goal/ReplanButton';
import { insightPrompt, insightText, parseInsightReply, type Insight, type Period } from './insights';
import { ti, type InsightKey } from './internal/i18n';
import { loadInsight, type Loaded } from './load';

const LIFT_KEY: Record<string, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };

export default function InsightPanel({ period, apiKey, model, canAsk, unit, onClose }: { period: Period; apiKey: string | null; model: string | null; canAsk: boolean; unit: 'kg' | 'lb'; onClose: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [replan, setReplan] = useState(false);

  useEffect(() => {
    let live = true;
    setData(null);
    setReplan(false);
    setError(false);
    void loadInsight(period, todayYmd()).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [period]);

  const w = (kg: number) => `${fmtNum(unit === 'kg' ? kg : kg / KG_PER_LB, 1)} ${unit}`;
  const rate = (kg: number) => `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${w(Math.abs(kg))}`;
  const title = ti(`title.${period}` as InsightKey);

  const ask = async () => {
    if (!data || busy) return;
    setBusy(true);
    setError(false);
    try {
      await addCoachMessage({ from: 'me', text: ti('me', { title }), at: Date.now() });
      const brief = await loadBrief(todayYmd(), { excludeAsk: true });
      const { coachJson } = await import('../../services/coachAi');
      const { raw } = await coachJson(insightPrompt(data.forPrompt, brief), { apiKey, model });
      const r = parseInsightReply(raw);
      if (!r) throw new Error('bad reply');
      const next = r.next.length ? `\n${ti('next')} ${r.next.map((s, i) => `${i + 1}) ${s}`).join(' ')}` : '';
      await addCoachMessage({ from: 'philip', text: `${r.message}${next}`, at: Date.now(), ...(r.outside ? { outside: true } : {}) });
      setReplan(r.replan);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(`${ti('copyIntro')}\n\n${insightText(data.insight)}`);
      toast(ti('copied'));
    } catch {
      toast(ti('copyFailed'));
    }
  };

  return (
    <StatPanel title={title} className="insight" aside={<span className="small num">{data ? ti('range', { from: fmtDate(data.insight.from, 'short'), to: fmtDate(data.insight.to, 'short') }) : ''}</span>}>
      {!data ? (
        <p className="small muted">{ti('loading')}</p>
      ) : (
        <div className="stack-sm" data-testid={`insight-${period}`}>
          <Numbers x={data.insight} w={w} rate={rate} />
          {canAsk ? (
            <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void ask()}>
              {busy ? ti('thinking') : ti('ask')}
            </button>
          ) : (
            <>
              <p className="small muted">{ti('noKey')}</p>
              <button type="button" className="btn btn-secondary btn-block" onClick={() => void copy()}>
                {ti('copy')}
              </button>
            </>
          )}
          {error && (
            <p className="small" role="alert">
              {ti('error')}
            </p>
          )}
          {replan && (
            <>
              <p className="small">{ti('replan')}</p>
              <ReplanButton />
            </>
          )}
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
            {ti('close')}
          </button>
        </div>
      )}
    </StatPanel>
  );
}

function Numbers({ x, w, rate }: { x: Insight; w: (kg: number) => string; rate: (kg: number) => string }) {
  return (
    <>
      <dl className="pm-rows">
        {x.food ? (
          <>
            <StatRow label={ti('food')} value={ti('foodVal', { n: x.food.logged, days: x.days })} />
            <StatRow label={ti('kcal')} value={x.food.avgTargetKcal !== null ? ti('kcalVal', { avg: x.food.avgKcal, target: x.food.avgTargetKcal }) : ti('kcalNoTarget', { avg: x.food.avgKcal })} />
            <StatRow label={ti('protein')} value={x.food.avgTargetProteinG !== null ? ti('proteinVal', { avg: x.food.avgProteinG, target: x.food.avgTargetProteinG }) : ti('proteinNoTarget', { avg: x.food.avgProteinG })} />
            <StatRow label={ti('proteinDays')} value={ti('proteinDaysVal', { n: x.food.proteinDays, days: x.food.logged })} />
          </>
        ) : (
          <StatRow label={ti('food')} value={ti('noFood')} />
        )}
        <StatRow label={ti('workouts')} value={ti('workoutsVal', { n: x.training.done, planned: x.training.planned })} />
        {x.weight ? (
          <>
            <StatRow label={ti('weight')} value={ti('weightVal', { from: w(x.weight.fromKg), to: w(x.weight.toKg), rate: rate(x.weight.perWeekKg) })} />
            {x.weight.goalPerWeekKg !== null && <StatRow label={ti('weightGoal')} value={ti('weightGoalVal', { rate: rate(x.weight.goalPerWeekKg) })} />}
          </>
        ) : (
          <StatRow label={ti('weight')} value={ti('noWeight')} />
        )}
      </dl>
      <p className="ex-label">{ti('liftsTitle')}</p>
      {x.lifts.length ? (
        <dl className="pm-rows">
          {x.lifts.map((l) => (
            <StatRow key={l.lift} label={t(LIFT_KEY[l.lift] as StringKey)} value={`${w(l.fromKg)} → ${w(l.toKg)}`} />
          ))}
        </dl>
      ) : (
        <p className="small muted">{ti('noLifts')}</p>
      )}
    </>
  );
}
