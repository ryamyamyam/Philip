/**
 * Story 27 (OBS-3E7166): the "why" line under an exercise follows the exercise itself, not the day's slot.
 * The slot line ("Upper back. Every press needs a strong shelf") was written for the menu's first pick and
 * read wrong once swaps, Focus re-picks and supersets put other exercises in the slot. Pure and tiny (the
 * workout chunk's budget), keyword rules over the exercise ids; null = no rule, the caller keeps the slot line.
 */
export type WhyMuscle =
  | 'upperChest' | 'chest' | 'lats' | 'midBack' | 'shoulders' | 'rearDelts'
  | 'biceps' | 'triceps' | 'core' | 'quads' | 'hamsGlutes' | 'calves';

const RULES: readonly (readonly [RegExp, WhyMuscle])[] = [
  [/calf/, 'calves'],
  [/leg-curl|seated-curl|reverse-hyper|nordic|glute-ham|rdl|hip-thrust|glute|back-extension|good-morning|kb-swing|b-stance|pull-through|hyperextension/, 'hamsGlutes'],
  [/crunch|plank|rollout|ab-wheel|knee-raise|leg-raise|captains|dead-bug|pallof|body-saw|woodchop/, 'core'],
  [/rear-delt|face-pull|reverse-pec|pull-apart|prone-y|reverse-fly/, 'rearDelts'],
  [/lateral-raise|y-raise|upright-row/, 'shoulders'],
  [/pulldown|pull-up|chin-up|pullover/, 'lats'],
  [/row/, 'midBack'],
  [/pushdown|triceps|kickback|skull|close-grip|overhead-.*extension|dips?$/, 'triceps'],
  [/curl/, 'biceps'],
  [/incline|low-to-high/, 'upperChest'],
  [/bench|chest-press|fly|pec-deck|push-up|crossover/, 'chest'],
  [/squat|leg-press|lunge|step-up|leg-extension|sissy|belt-squat/, 'quads'],
  [/ohp|shoulder-press|overhead-press|arnold|landmine-press/, 'shoulders'],
];

export function whyMuscle(exerciseId: string): WhyMuscle | null {
  for (const [re, m] of RULES) if (re.test(exerciseId)) return m;
  return null;
}
