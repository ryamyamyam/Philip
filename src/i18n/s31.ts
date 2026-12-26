/**
 * Story 31 strings (D-054). Same rules as en.ts: words only (no emoji), Philip's voice for his lines, plain
 * words for data and errors. Never comment on body, weight or appearance. Lazy: only the screens that use them
 * import this pack.
 */
import type { Vars } from './index';

export const s31Strings = {
  // PB-8.7: the Strength record chart.
  'rec.legendStart': 'Red: the PR you entered at setup',
  'rec.legendLogged': 'Green: a PR you did and logged',
  'rec.legendModel': 'Grey: my estimate (training max steps, research rate, hard sets)',
  'rec.pill': 'Record {w}',
  // Story 39 (G-B14): between re-tests the number is worked out, not lifted. Say so.
  'rec.estimate': 'Estimated best {w}',
  'rec.estimateAria': 'Estimated best: {w}',
  'rec.pillSet': '{w} x {reps}',
  'rec.pillAria': 'Record: {w}',
  'rec.caption': '{lift}: record {w} ({date}), {delta} since your PR of {pr} on {prDate}.',
  'rec.captionFlat': '{lift}: record {w}, about your PR from {prDate}. The line climbs as you train.',
  'rec.why.start': 'Starting point: the PR you entered.',
  'rec.why.logged': 'Last point: the PR you logged, {set}.',
  'rec.why.model': 'Last point: +{step} from {done} of {planned} sets that week.',
  'rec.why.modelSmall': 'Last point: a small step up from {done} of {planned} sets that week. Records build slowly; hard sets move it faster.',
  'rec.why.hard': 'Last point: raised by your hard set, {set}.',
  'rec.why.low': 'Dropped to {w}: two sessions in a row below the estimate.',
  'rec.why.away': 'Dropped after {days} days without this lift (strength holds about 3 weeks).',
  'rec.why.tm': 'Last point: your training max went up to {tm}, so your record moved with it.',
  'rec.allBy': 'Strength goal: all Big 4 on target by {date}.',
  'rec.allReached': 'Strength goal: all Big 4 have reached this cycle\'s target.',
  'rec.allOff': 'Strength goal: on a cut, the aim is to hold these numbers.',
  'rec.liftBy': 'Target {w}: on track for {date}.',
  'rec.liftReached': 'Target {w}: reached.',
  'rec.noPr': '{lift}: no PR yet. Enter one in Settings › Re-test or log one below, and the line starts there.',
  'rec.howTitle': 'How this line works',
  'rec.how':
    'The line is your record, so it starts at your PR and only climbs while you train. Each week you train a lift, it grows by the rate research measured for your years of lifting (about 10 % in your first year, about 1 % a year after that), scaled by the share of planned sets you did. Eating less or more does not change it: studies found strength gains hold in a deficit. A hard set (2 or fewer reps left, or a + set) that beats the line lifts it straight away; a jump over 5 % waits for a second session. Each time your training max steps up after a cycle you hit, the line rises to the 1RM it implies. It only drops with a reason: two sessions in a row with measured sets (a logged reps-left number, or reps short of the order) more than 5 % below it, more than 3 weeks without the lift, or a lower PR you logged. Light sets never count: they cannot show a max.',
  // Log a PR.
  'pr.log': 'Log a PR',
  'pr.title': 'Log a PR',
  'pr.lift': 'Lift',
  'pr.kg': 'Weight',
  'pr.reps': 'Reps',
  'pr.date': 'Date',
  'pr.save': 'Save PR',
  'pr.cancel': 'Cancel',
  'pr.bad': 'Enter a weight above 0 and 1 to 12 reps, on a date that is not in the future.',
  'pr.saved': 'Logged. That is a record on the books.',
  'pr.useTm': 'Use it for my training max?',
  'pr.useTmLine': 'Your loads stay on your training max until you say so. Yes sets it from this PR, the same as a re-test, from your next workout.',
  'pr.oneRm': 'Counts as {w} for one rep.',
  // Story 31.2: (i) next to the targets.
  'pfc.infoAria': 'How protein, fat and carbs are set',
  'pfc.proteinH': 'Protein:',
  'pfc.protein':
    'On a bulk, 2.0 g per kg of body weight, every day. A meta-analysis of 49 trials (Morton et al. 2018) found muscle gains stop improving at about 1.6 g/kg; 2.0 g/kg sits safely above that. On a cut it is 2.0-2.4 g/kg, to protect muscle.',
  'pfc.fatH': 'Fat:',
  'pfc.fat': 'Never below the higher of 0.6 g/kg and 20 % of calories, for hormones and vitamin absorption; usually about 25 % of calories.',
  'pfc.carbsH': 'Carbs:',
  'pfc.carbs': 'Whatever calories are left after protein and fat. Carbs fuel hard training, so they get the remainder.',
  'pfc.daysH': 'Gym and rest days:',
  'pfc.days': 'With carb cycling on, gym days get more carbs and less fat, rest days the reverse. The week adds up to the same calories.',
  // RIR chips (OBS-7402B7).
  'rir.logged': 'Logged: {n} left.',
  'rir.loggedNone': 'Logged: nothing left.',
  'rir.loggedFive': 'Logged: 5 or more left.',
  'rir.decides': 'This answer helps decide your next training max.',
  'rir.slip': 'That was far harder than ordered. Tap another number if that was a slip.',
  // Several photos of one meal (Story 31 part 4).
  'photos.aria': 'Photos of this meal',
  'photos.of': 'Photo {n} of {total}',
  'photos.describe': 'About this photo (optional)',
  'photos.placeholder': 'e.g. I had half of this',
  'photos.remove': 'Remove photo',
  'photos.add': 'Add photo',
  'photos.max': 'Up to {n} photos for one meal. The rest were left out.',
  'photos.oneMeal': 'All photos are one meal. Swipe to see each one.',
  // "When did you start lifting?" (Story 31 part 8).
  'start.q': 'When did you start lifting?',
  'start.byDate': 'Enter by date',
  'start.byYears': 'Enter number of years',
  'start.pick': 'Pick one.',
  'start.yearsAgo': 'Years ago',
  'start.yearsHint': 'Half a year is 0.5.',
  'start.why': 'Pick date or years first.',
  'start.orDate': 'Date you started',
  'start.save': 'Save',
  'start.bad': 'Enter 0 to 60 years, or a date that is not in the future and at most 60 years back.',
  'start.confirm': 'That would be {n} years ago. Is that correct?',
  'start.confirmNew': 'That would be less than a month ago. Is that correct?',
  'start.yes': 'Yes',
  'start.change': 'Change',
  'start.current': 'About {n} years ago',
  'start.since': 'Since {date}, about {n} years',
  'start.saved': 'Saved.',
} as const;

export type S31Key = keyof typeof s31Strings;

export function t31(key: S31Key, vars?: Vars): string {
  const s: string = s31Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
