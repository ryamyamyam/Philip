/**
 * Story 18 strings (D-041): Progress groups, Progress estimation and the workout CSV export. A lazy pack
 * like s17.ts, so the first screen's size budget doesn't move. Words only (no emoji); Philip's voice for
 * his lines, plain words for data and errors. Never comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const s18Strings = {
  // Progress groups
  'progress.goals': 'Goals',
  'progress.estimate': 'Progress estimation',

  // Progress estimation
  'est.intro': 'Every lift for the next four weeks, if you hit what I order each session. Miss a set and the later numbers move.',
  'est.exercise': 'Exercise',
  'est.week': 'W{n}',
  'est.weekAria': 'Week {n}, {from} to {to}',
  'est.deload': 'deload',
  'est.projected': 'projected',
  'est.done': 'done',
  'est.needsTm': 'needs a max',
  'est.empty': '–',
  'est.legend': 'Weight × reps × sets. One set has no × sets. * warm-up, + as many as you can, 2× per hand, BW body weight.',
  'est.unitsOne': 'Weights in {unit}.',
  'est.unitsMixed': 'Barbell in {bar}, dumbbells and machines in {acc}.',
  'est.projectedNote': 'Projected weeks belong to your next cycle. I set the real numbers when that cycle starts.',
  'est.noCycle': 'Start a cycle and I’ll map out your next four weeks.',
  'est.noProgram': 'Set up your lifts first. Then I’ll show you where they are heading.',
  'est.scroll': 'Swipe the table sideways for later weeks.',

  // Export
  'export.button': 'Export',
  'export.title': 'Export workouts',
  'export.rangeLabel': 'What to export',
  'export.today': 'Today',
  'export.week': 'This week',
  'export.4w': 'Next 4 weeks',
  'export.weekModeLabel': 'Which days',
  'export.weekFull': 'Full week (Mon–Sun)',
  'export.weekRest': 'Today onward',
  'export.preview': '{n} workouts · {rows} set rows',
  'export.previewOne': '1 workout · {rows} set rows',
  'export.none': 'No workouts in this range.',
  'export.format': 'A CSV file. Numbers and Excel open it.',
  'export.save': 'Save to Files',
  'export.saved': 'Exported {name}.',
  'export.failed': 'Could not export the file. Try again.',
  'export.shareTitle': 'Philip workouts',

  // CSV (data, plain words)
  'csv.date': 'Date',
  'csv.weekday': 'Weekday',
  'csv.week': 'Week',
  'csv.dayLift': 'Day lift',
  'csv.exercise': 'Exercise',
  'csv.setGroup': 'Set group',
  'csv.weight': 'Weight',
  'csv.unit': 'Unit',
  'csv.reps': 'Reps',
  'csv.sets': 'Sets',
  'csv.status': 'Status',
  'csv.kind.warmup': 'Warm-up',
  'csv.kind.main': 'Work',
  'csv.kind.amrap': 'AMRAP',
  'csv.kind.top': 'Top',
  'csv.kind.backoff': 'Back-off',
  'csv.kind.accessory': 'Accessory',
  'csv.status.done': 'done',
  'csv.status.planned': 'planned',
  'csv.status.deload': 'deload',
  'csv.status.projected': 'projected',
  'csv.status.skipped': 'skipped',
  'csv.unitHand': '{unit} per hand',
  'csv.unitAdded': '{unit} added',
  'csv.unitAssist': '{unit} assist',
  'csv.bodyweight': 'body weight',
  'csv.seconds': '{n} s',
  'csv.dayLift.value': 'Day {day} · {lift}',
  'csv.wd.0': 'Sun',
  'csv.wd.1': 'Mon',
  'csv.wd.2': 'Tue',
  'csv.wd.3': 'Wed',
  'csv.wd.4': 'Thu',
  'csv.wd.5': 'Fri',
  'csv.wd.6': 'Sat',
} as const;

export type S18Key = keyof typeof s18Strings;

export function t18(key: S18Key, vars?: Vars): string {
  const s: string = s18Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
