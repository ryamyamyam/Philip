import { createContext, useContext } from 'react';
import type { Meal, YMD } from './db/types';
import type { Tab } from './hooks/useRoute';
import type { LiftId } from './lib/training/program';
import type { ReviewItem } from './views/photo/reviewModel';

export type SheetState =
  | { kind: 'add'; date: YMD; meal: Meal }
  | { kind: 'entry'; date: YMD; meal: Meal; entryId?: string }
  /** Story 31 (D-054): one or more photos (at most PHOTO_MAX) of one meal. */
  | { kind: 'photo'; date: YMD; meal: Meal; files: File[] }
  // Story 39 (F-B7): every photo of the meal, not just the first. The notes always covered them all.
  | { kind: 'handoff'; date: YMD; meal: Meal; files: File[]; details?: string | null }
  | {
      kind: 'review';
      date: YMD;
      meal: Meal;
      items: ReviewItem[];
      provider: 'gemini' | 'claude-handoff';
      model: string;
      notes: string[];
      analyzedAt: number;
      notice?: string | null;
      /** Story 39 (F-A6): the model's own total disagreed with its items. */
      totalsMismatch?: boolean;
      /** Story 39 (F-B12): foods the reply named beyond the twenty we take. */
      dropped?: number;
      /** Set when logging a saved meal (Story 3): usage is bumped on save. */
      savedMealId?: string | null;
      /** Sheet title override (e.g. the saved meal's name). */
      title?: string | null;
    }
  | { kind: 'suggest'; date: YMD }
  /** Story 11: goal reached / off the plan → next goal → Philip's plan. */
  | { kind: 'goal'; /** Story 12: the owner asked for a fresh plan (Update goals, was Re-plan with Philip). */ manual?: boolean; /** 0.12.3: ask Philip as soon as the sheet opens (from a weigh-in). */ autoAsk?: boolean }
  /** Story 14 (OBS-92D8DB): "Why this plan", optionally for a phase picked on screen (the briefing). */
  | { kind: 'whyPlan'; phase?: 'lose' | 'maintain' | 'gain' }
  /** Story 37 (D-060): "Why isn't this moving?" — the trace behind a stuck number, for one Big 4 lift. */
  | { kind: 'whyStuck'; lift?: LiftId }
  /** Story 16: today's plan under Philip's Playbook (shown once on 0.16.1; reopened from Settings). */
  | { kind: 'playbook'; /** Story 17: the 0.17.1 maintenance re-check (PB-2.2) instead. */ update?: 'tdee' }
  /** Story 18: export workouts as CSV (range preset by where it opened). */
  | { kind: 'exportWorkout'; range?: 'today' | 'week' | '4w' }
  /** Story 26 (PB-2.4): the weekly calorie check. */
  | { kind: 'calibrate' };

export interface UI {
  date: YMD;
  setDate: (d: YMD) => void;
  openSheet: (s: SheetState) => void;
  closeSheet: () => void;
  navigate: (tab: Tab) => void;
}

export const UICtx = createContext<UI | null>(null);

export function useUI(): UI {
  const ui = useContext(UICtx);
  if (!ui) throw new Error('UICtx missing');
  return ui;
}
