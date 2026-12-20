import { useMemo } from 'react';
import { StatPanel } from '../components/StatPanel';
import { StatRow } from '../components/StatRow';
import { useCycles, useProfile, useTmHistory, useTrainingProgram, useWorkoutSessions } from '../hooks/useData';
import { t, type StringKey } from '../i18n';
import { tp } from '../i18n/playbook';
import { t31 } from '../i18n/s31';
import { fmtDate } from '../lib/format';
import { linesFor } from '../lib/strength/e1rm';
import { combinedRecordDate, recordDate, recordLines } from '../lib/training/recordLine';
import { LIFTS, type LiftId } from '../lib/training/program';
import { liftOf } from '../lib/training/sessionLog';
import { fmtIn } from './workout/units';

const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };

/**
 * Story 16 (PB-8.2) + Story 31.2: the strength goal in Progress › Goals. Each Big-4 target comes from the cycle
 * plan; the date is when each lift's record line (PB-8.7, the same line as the Strength charts) reaches it at the
 * planned pace. No "not enough sessions": every lift has a record from its entered PR.
 */
export function StrengthGoal() {
  const program = useTrainingProgram();
  const profile = useProfile();
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const tmHistory = useTmHistory();
  const cycle = program && program.currentCycle > 0 ? (cycles?.find((c) => c.index === program.currentCycle) ?? null) : null;
  const lines = useMemo(() => (cycle ? linesFor(cycle) : null), [cycle]);
  const records = useMemo(() => (program && sessions && tmHistory ? recordLines({ sessions, tmHistory, program, profile: profile ?? null, liftOf }) : null), [program, sessions, tmHistory, profile]);
  if (!program || !cycle || !lines || !records) return null;
  const unit = profile?.unitPrefs.weight ?? program.weightUnit;
  const dates = LIFTS.filter((l) => lines[l]).map((l) => recordDate(records[l].at(-1) ?? null, lines[l]));
  const all = combinedRecordDate(dates);
  const head = all.kind === 'date' ? t31('rec.allBy', { date: fmtDate(all.date, 'medium') }) : all.kind === 'reached' ? t31('rec.allReached') : all.kind === 'off' ? t31('rec.allOff') : tp('sg.dateNone');
  return (
    <StatPanel title={tp('sg.title')}>
      <p className="small" data-testid="strength-goal-date">
        <strong>{head}</strong>
      </p>
      <dl className="pm-rows">
        {LIFTS.map((l) => {
          const line = lines[l];
          if (!line) return null;
          const now = records[l].at(-1)?.kg ?? null;
          return (
            <StatRow
              key={l}
              label={t(LIFT_KEY[l])}
              value={`${now !== null ? fmtIn(now, unit) : '–'} → ${cycle.phase === 'lose' ? tp('sg.hold', { kg: fmtIn(line.target, unit) }) : tp('sg.target', { kg: fmtIn(line.target, unit), date: fmtDate(line.targetDate, 'short') })}`}
            />
          );
        })}
      </dl>
    </StatPanel>
  );
}
