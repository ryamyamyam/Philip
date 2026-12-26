import { Suspense } from 'react';
import type { SheetState } from '../ui';
import { AddSheet } from './AddSheet';
import { EntrySheet } from './EntrySheet';

const PhotoSheet = lazyRetry(() => import('./photo/PhotoSheet'));
const HandoffSheet = lazyRetry(() => import('./photo/HandoffSheet'));
// Eager: manual and saved-meal logging go through the review sheet and must work offline on first tap.
import ReviewSheet from './photo/ReviewSheet';
import { lazyRetry } from '../lib/lazyRetry';
const SuggestSheet = lazyRetry(() => import('./SuggestSheet'));
const GoalSheet = lazyRetry(() => import('./goal/GoalSheet'));
const UpdateGoalsSheet = lazyRetry(() => import('./goal/UpdateGoalsSheet'));
const WhyPlanSheet = lazyRetry(() => import('./learn/WhyPlanSheet'));
const WhyStuckSheet = lazyRetry(() => import('./learn/WhyStuckSheet'));
const PlaybookSheet = lazyRetry(() => import('./playbook/PlaybookSheet'));
const ExportSheet = lazyRetry(() => import('./workout/ExportSheet'));
const CalibrateSheet = lazyRetry(() => import('./goal/CalibrateSheet'));

export function SheetHost({ sheet }: { sheet: SheetState }) {
  switch (sheet.kind) {
    case 'add':
      return <AddSheet key={`add-${sheet.date}`} date={sheet.date} meal={sheet.meal} />;
    case 'entry':
      return <EntrySheet key={sheet.entryId ?? 'new'} date={sheet.date} meal={sheet.meal} entryId={sheet.entryId} />;
    case 'photo':
      return (
        <Suspense fallback={null}>
          <PhotoSheet date={sheet.date} meal={sheet.meal} files={sheet.files} />
        </Suspense>
      );
    case 'handoff':
      return (
        <Suspense fallback={null}>
          <HandoffSheet date={sheet.date} meal={sheet.meal} files={sheet.files} details={sheet.details ?? null} />
        </Suspense>
      );
    case 'suggest':
      return (
        <Suspense fallback={null}>
          <SuggestSheet date={sheet.date} />
        </Suspense>
      );
    case 'review':
      return <ReviewSheet {...sheet} />;
    case 'goal':
      return (
        <Suspense fallback={null}>
          {/* Story 15: every manual plan change is "Update goals"; goal events (reached, off track) keep the goal sheet. */}
          {sheet.manual === true ? <UpdateGoalsSheet /> : <GoalSheet />}
        </Suspense>
      );
    case 'whyPlan':
      return (
        <Suspense fallback={null}>
          <WhyPlanSheet {...(sheet.phase ? { phase: sheet.phase } : {})} />
        </Suspense>
      );
    case 'whyStuck':
      return (
        <Suspense fallback={null}>
          <WhyStuckSheet {...(sheet.lift ? { lift: sheet.lift } : {})} />
        </Suspense>
      );
    case 'playbook':
      return (
        <Suspense fallback={null}>
          <PlaybookSheet kind={sheet.update ?? 'playbook'} />
        </Suspense>
      );
    case 'exportWorkout':
      return (
        <Suspense fallback={null}>
          <ExportSheet {...(sheet.range ? { range: sheet.range } : {})} />
        </Suspense>
      );
    case 'calibrate':
      return (
        <Suspense fallback={null}>
          <CalibrateSheet />
        </Suspense>
      );
  }
}
