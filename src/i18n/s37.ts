/**
 * Story 37 (D-060): "Why isn’t this moving?" — the words for the trace. Plain text: it is a diagnostic,
 * so every line names a fact or a rule and none of them comments on his body. No emoji.
 */
import type { Vars } from './index';

export const s37Strings = {
  'stuck.title': 'Why isn’t this moving?',
  'stuck.line': 'You asked why the numbers sit still. Here is every decision behind them, in full. No excuses in it, mine or yours.',
  'stuck.pick': 'Which lift',
  'stuck.open': 'Why isn’t this moving?',

  /* Part A: keeping the record safe */
  'data.retry': 'Ask again to keep my data',
  'data.retryOk': 'The browser is keeping your data now.',
  'data.retryNo': 'The browser still will not promise it. Adding Philip to your Home Screen and using it for a few days usually changes that.',
  'data.verify': 'Check the last file',
  'data.verified': '{rows} rows across {tables} tables, {from} to {to}. Backup format {schema}.',
  'data.verifiedFields': 'Includes: {fields}.',
  'data.verifyBad': 'That file could not be read. Export again and check it before trusting it.',
  // Story 39 (S-A1): the check runs the real import now, so it can say a file import would refuse.
  'data.verifyRefused': 'Import would refuse this file: {reason}. Export again and check it before trusting it.',
  'data.verifyNone': 'Export a backup first, then check it here.',
  'data.verifyMissing': 'That file is incomplete. It has no {sections}. Export again and check the new file before you rely on it.',
  'data.verifyStale': 'From your last export. Export again to check a fresh file.',
  'data.backupNote': 'This is the file that puts everything back. Keep it somewhere other than this phone, and remember that anyone who opens it can read everything in it.',
  // Story 39 (S-B8): it said "the whole history", and food, targets and imported past training are
  // not in it. Named for what it holds, and plainly not a backup.
  'data.csv': 'Export weigh-ins and workouts (CSV)',
  'data.csvNote': 'This is not a backup. Weigh-ins with their body readings and every set you logged, in plain CSV: readable without Philip, whatever happens to the app. Food, targets and imported past training are not in it, and nothing can be put back from it.',
  /* C2: keeping the goal moves the body-fat target */
  'keep.moves': 'Holding {kg} by {date} means the body fat line goes to {to} % (it was {from} %). That is the ceiling: every kilo of muscle you add lands you under it.',
  'keep.same': 'Holding {kg} by {date} still fits your body fat line of {to} %.',
  'keep.refused': 'Holding {kg} by {date} would need a body fat line of {needed} %, under the {floor} % floor. The date has to move instead.',
  'keep.impossible': 'Holding {kg} would put you at or under the lean mass you already carry. The goal needs a new weight.',
  'stuck.lift.squat': 'Squat',
  'stuck.lift.bench': 'Bench press',
  'stuck.lift.rdl': 'Romanian deadlift',
  'stuck.lift.ohp': 'Overhead press',

  /* Training max */
  'stuck.tm.title': 'Your training max, cycle by cycle',
  'stuck.tm.none': 'No cycle has been logged for this lift yet.',
  // Story 38: the short answer, above the cycle-by-cycle rows. Why it stayed, what earns the next one,
  // and when it is looked at again. There is no cycle end date in the record, so none is promised here.
  'stuck.tm.sum.new': 'Nothing has closed yet, so your training max is still the {kg} kg it started at.',
  'stuck.tm.sum.hold': 'Your training max is holding at {kg} kg.',
  'stuck.tm.sum.holdN': 'Your training max has held at {kg} kg for the last {n} closed cycles.',
  'stuck.tm.sum.step': 'Your training max went up to {kg} kg when cycle {n} closed.',
  'stuck.tm.sum.why.hit': 'The work was there. What it earned has not added up to a whole step yet.',
  'stuck.tm.sum.why.miss': 'A deciding set came in under its reps, or was ground out harder than it was ordered, so that cycle earned nothing.',
  'stuck.tm.sum.why.pain': 'Pain was logged, so nothing steps. That is the rule doing its job.',
  'stuck.tm.sum.why.none': 'No deciding set counted, so there was nothing to judge. The weight holds and no miss goes on your record.',
  'stuck.tm.sum.why.unrated': 'The deciding sets were there, but too few carried your own reps-left answer for a step to be earned.',
  'stuck.tm.sum.need': 'A step costs {need} kg of earnings. You have {bank} banked, so {left} kg to go.',
  'stuck.tm.sum.one': 'One more cycle hit clean covers it: {earn} kg a cycle, half that if a deciding set is ground out.',
  'stuck.tm.sum.many': 'Another {n} cycles hit clean cover it: {earn} kg a cycle, half that if a deciding set is ground out.',
  'stuck.tm.sum.unknown': 'No training max is on record for this lift yet, so there is no rate to work from.',
  'stuck.tm.sum.safe': 'Banked earnings are never lost. A cycle you miss keeps the bank, and so does a change of plan.',
  'stuck.tm.sum.review': 'Looked at again when cycle {n} closes. Nothing moves part way through a cycle.',
  'stuck.tm.sum.reviewNone': 'Looked at again when the next cycle closes. Nothing moves part way through a cycle.',
  'stuck.tm.head': 'Cycle {n} · Block {b}{effort}',
  'stuck.tm.legacy': ' · loads from before the correction',
  'stuck.tm.phaseIn': ' · half way onto the corrected loads',
  'stuck.tm.open': 'Still running. Nothing is decided until it closes.',
  'stuck.tm.step': 'Stepped {from} to {to} kg.',
  'stuck.tm.hold': 'Held at {from} kg.',
  'stuck.tm.earned': 'This cycle earned {earned} kg towards a step{halved}. Banked: {bank} of {need} kg.',
  'stuck.tm.halved': ', halved because a deciding set was ground out',
  'stuck.tm.evidence': '{deciding} deciding sets counted, {logged} of them with your own reps-left answer. The rule wants {min}.',
  'stuck.tm.dropped': '{n} logged sets were left out of the decision: {why}.',
  'stuck.tm.mismatch': 'Recorded as {applied} kg, which is not what the rule works out. That is a bookkeeping fault, not a training one.',

  /* Why a cycle ended as it did */
  'stuck.why.hit': 'You did the work the plan asked for, so it steps.',
  'stuck.why.miss': 'A deciding set came in under its reps, or was ground out harder than it was ordered.',
  'stuck.why.pain': 'Pain was logged, so nothing steps.',
  'stuck.why.none': 'No deciding set counted at all, so there was nothing to judge. The weight holds and no miss is recorded.',
  'stuck.why.unrated': 'The deciding sets were there but too few carried a reps-left answer, so the step could not be earned.',

  /* Why a set was left out */
  'stuck.drop.warmup': 'warm-ups',
  'stuck.drop.timed': 'timed holds',
  'stuck.drop.notDone': 'not ticked done',
  'stuck.drop.noReps': 'no reps logged',
  'stuck.drop.noLoad': 'no load logged',
  'stuck.drop.fatiguedShort': 'short sets on a day the main lift came after other work, which never count as a miss',
  'stuck.drop.notDeciding': 'not a deciding set',
  'stuck.drop.estimateBeaten': 'estimates set aside once you logged a reps-left answer on the exercise',
  'stuck.drop.orderTooEasy': 'ordered too far from failure to say anything about your max',
  'stuck.drop.effortTooEasy': 'worked out as too far from failure to say anything about your max',
  'stuck.drop.lowerBound': 'logged as five or more reps left, which can only raise the line, never set it',

  /* Chart points */
  'stuck.chart.title': 'Every chart point, session by session',
  'stuck.chart.none': 'No session has been logged for this lift yet.',
  'stuck.chart.plotted': '{date}: {kg} kg, from your own answer.',
  'stuck.chart.estimated': '{date}: {kg} kg, worked out from the load.',
  'stuck.chart.skipped': '{date}: skipped.',
  'stuck.chart.otherMachine': '{date}: a different machine, so it is kept out of the charts.',
  'stuck.chart.noQualifyingSet': '{date}: no set could set a point — {why}.',
  'stuck.chart.notHigher': '{date}: {kg} kg did not beat {floor} kg, and this day only counts when it does.',
  'stuck.chart.more': '{n} earlier sessions not listed.',

  /* Strength date */
  'stuck.date.title': 'The strength date',
  'stuck.date.date': 'All four reach their targets by {date}.',
  'stuck.date.reached': 'Already there, as of {date}.',
  'stuck.date.notEnough': 'No date yet: {lifts} cannot be projected.',
  'stuck.date.off': 'Off the pace on {lifts}.',
  'stuck.date.lift': '{points} sessions with a usable ratio, {recent} of them read ({needed} needed). Recent effort against the plan: {ratio}.',
  'stuck.date.noLine': 'This lift has no planned line in the running cycle, so it cannot be projected.',
  'stuck.date.tooFewSessions': 'Too few sessions with a usable ratio to project from.',
  'stuck.date.offPace': 'Recent sessions sit under the plan, so no date is given.',

  /* Record-line points (the chart on screen) */
  'stuck.rec.title': 'Every point on the chart, and what put it there',
  'stuck.rec.none': 'No record line yet for this lift.',
  'stuck.rec.row': '{date} · {kg} kg — {why}',
  'stuck.rec.start': 'the PR you entered at setup.',
  'stuck.rec.logged': 'a PR you logged: {kg} kg for {reps}.',
  'stuck.rec.model': 'the modelled week: {done} of {planned} work sets done, worth {step} kg.',
  'stuck.rec.modelFlat': 'the modelled week: {done} of {planned} work sets done, worth less than 0.1 kg, so the number did not change.',
  'stuck.rec.hard': 'a hard set that beat the line: {kg} kg for {reps}.',
  'stuck.rec.low': 'two sessions below the line, so it came down to {kg} kg.',
  'stuck.rec.away': 'time away: {days} days, so the line gave some back.',
  'stuck.rec.tm': 'your training max was earned up to {tmKg} kg, and the record followed it.',
  'stuck.rec.rate': 'At {years} years trained the model adds {pct} % a week, about {kg} kg on this lift. Below what the chart can show, so a flat line here is the model being honest, not stuck.',

  /* Evidence from his own lifting (addition D) */
  'stuck.ev.title': 'What your lifting has told the chart',
  'stuck.ev.none': 'Nothing. In {sessions} finished sessions, not one set has set or moved a chart point.',
  'stuck.ev.some': '{n} of {sessions} finished sessions set or moved a chart point.',
  'stuck.ev.how': 'A set only counts as evidence when you answer the reps-left question with 2 or less, or when it is a + set taken near failure. You answered on {logged} of {sessions} sessions. That answer is what turns your lifting into movement on the chart.',
  'stuck.ev.noPr': 'You have never logged a PR, so the chart has no green points at all — only the record it estimates and the steps your training max earns.',

  /* Rest, derived from the tick stamps (Part D phase 1) */
  'stuck.rest.title': 'The rest you actually take',
  'stuck.rest.none': 'No session carries the tick times yet, so there is nothing to read.',
  'stuck.rest.within': 'Between sets: {actual} against {ordered} ordered.',
  'stuck.rest.superset': 'Between superset partners: {actual} against {ordered} ordered.',
  'stuck.rest.between': 'Moving to the next exercise: {actual}.',
  'stuck.rest.session': 'Your sessions run {min} minutes from first tick to last, over {n} sessions that carry the times.',
  'stuck.rest.how': 'Read from when you ticked each set, not from a stopwatch, so a set logged late reads as a long rest. Gaps under {short} s and over {long} min are left out. Philip keeps ordering the rest the research asks for; what this changes is how long he expects your session to take.',

  /* Where a cold start's time goes */
  'boot.title': 'How long Philip takes to open',
  'boot.none': 'No cold start measured yet. Close Philip completely and open it again.',
  'boot.median': 'Median {total} over the last {n} opens.',
  'boot.split': 'Last open {total}: loading {shell}, database {db}, your profile {profile}, drawing {render}.',
  'boot.worst.shell': 'Most of it is the browser loading Philip itself. That needs the code split up, not a setting.',
  'boot.worst.db': 'Most of it is opening the database. Two years of history is a lot to open.',
  'boot.worst.profile': 'Most of it is the first read from the database.',
  'boot.worst.render': 'Most of it is drawing the first screen.',

  /* The gap between the ordered session and the real one (PB-5.9, read-only) */
  'pace.gap': 'Philip sizes a day for {budget} minutes. Your last {n} sessions with tick times ran a median {real}.',
  'pace.over': 'That is {pct} % longer than the budget. Philip still sizes the menu for {budget}: he does not know your pace yet.',
  'pace.under': 'That fits inside the budget.',

  /* Pace (addition 3) */
  'stuck.pace.title': 'Why Philip says you are drifting',
  'stuck.pace.none': 'No running cycle, so there is no pace to judge.',
  'stuck.pace.early': 'Day {days} of the cycle. A pace is only judged from day {from}.',
  'stuck.pace.rates': 'Planned {planned} %/week. Yours {actual} %/week, from the weight trend.',
  'stuck.pace.noRate': 'Not enough weigh-ins in the window to work out your pace.',
  'stuck.pace.trend': 'Trend weight {kg} kg on day {days} of the cycle.',
  'stuck.pace.maint': 'Measured maintenance {kcal} kcal, from {logged} logged days and {weighIns} weigh-ins.',
  'stuck.pace.maintRough': 'Maintenance not measured yet: {logged} logged days and {weighIns} weigh-ins in the window are too few to trust.',
} as const;

export type S37Key = keyof typeof s37Strings;

export function t37(key: S37Key, vars?: Vars): string {
  const s: string = s37Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
