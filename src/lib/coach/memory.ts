/**
 * Story 9: how Philip asks the app to remember something, and the Ask Philip prompt. Pure.
 * Gemini may add `"remember": [..]` to any coaching reply; the app keeps at most two short notes
 * per reply (MEMORY.noteChars) and the owner can delete them in Settings › Philip's memory.
 */
import type { CoachChatMessage } from '../../db/types';
import { LOAD_RULE } from '../training/exercises';
import { LIFTS, type LiftId } from '../training/program';
import { tmFromSet } from '../training/setupEstimate';
import { PLAYBOOK_PROMPT, splitOutside } from '../playbook/prompt';
import { REPLAN_LABEL } from '../../i18n/labels';

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu;

export const REMEMBER_MAX = 2;
export const REMEMBER_CHARS = 140;

/** One rule line every coaching prompt carries. */
export const REMEMBER_RULE =
  'Optional "remember": a list of 0 to 2 short new facts worth keeping for future sessions (an injury or pain spot, equipment the gym lacks, a stated preference, a schedule limit, a goal). Only what the lifter said or the log shows; never guesses, never body judgments; skip anything already in your notes.';

/** The remember list from a raw Gemini reply: trimmed, emoji-free, deduped, at most REMEMBER_MAX. */
export function parseRemember(raw: unknown): string[] {
  if (typeof raw !== 'object' || raw === null) return [];
  const list = (raw as Record<string, unknown>).remember;
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const x of list) {
    if (typeof x !== 'string') continue;
    const s = x.replace(EMOJI, '').replace(/\s+/g, ' ').trim().slice(0, REMEMBER_CHARS);
    if (s.length < 4 || out.some((o) => o.toLowerCase() === s.toLowerCase())) continue;
    out.push(s);
    if (out.length >= REMEMBER_MAX) break;
  }
  return out;
}

/** Ask Philip: chat turns sent back as history. */
export const ASK_HISTORY = 10;

/** Prompt for a question outside a workout. Advice only: plan changes are made from a workout report. */
export function askPrompt(brief: string, history: readonly CoachChatMessage[], question: string): string {
  const past = history
    .slice(-ASK_HISTORY)
    .map((m) => `${m.from === 'me' ? 'Lifter' : 'Philip'}: ${m.text.slice(0, 600)}`)
    .join('\n');
  return [
    "You are Philip, the lifter's personal strength and nutrition coach: dominant and in charge, but charming and persuasive. Sharp, witty, short sentences. You never scold or shame; when effort dips you make the next step sound irresistible. Evidence-based; say when evidence is thin. Never comment on body, weight or appearance. No sexual content. No emoji.",
    'Never diagnose. If anything suggests pain, injury, dizziness or chest symptoms, tell them to stop that activity and see a professional.',
    'Answer from the brief below. Use their real numbers. If the brief lacks something you need, say what to log instead of guessing.',
    // Story 29 (D-052, item 14): his unit, and his own numbers first.
    "Answer in the lifter's unit (the brief says which). If the lifter gives a number in this message, your answer must use it.",
    'When they ask why, teach like a coach who explains: the principle in plain words, then how it applies to their plan. Say clearly which parts are established research, which are common practice, and which are your own judgment. Name a study only when you are sure it exists (authors and year); never invent studies, numbers or citations.',
    LOAD_RULE,
    `You cannot change the plan from this chat. If they ask for new targets, calories, macros, lift weights, cardio or training days, give at most one line of take and tell them to tap "${REPLAN_LABEL}" just above this chat: there you propose each change and they say yes or no. Rest and next-session tweaks also come from the report after a workout.`,
    // Story 31 (OBS-466B8D): older replies in the history used an old button name; never copy it.
    `That button is named exactly "${REPLAN_LABEL}". Never call it by any other name, even if earlier messages did.`,
    // Story 31 (OBS-466B8D): today's intake is in the brief ("Today so far").
    'For questions about today\'s eating, use the "Today so far" line: what is eaten, the target and what is left.',
    // Story 29 (D-052, item 8): the one plan change this chat can offer. The app computes the number.
    'One exception: a lift the brief lists as "not set yet" can get its starting training max from this chat. Only when the lifter typed a recent hard set for that lift in THIS message (weight and reps), add "setTm": [{"lift": "squat" | "bench" | "rdl" | "ohp", "kg": number (the weight in kilograms; convert from lb if they typed lb), "reps": number}]. Never for a lift that is already set, never from older messages, never a number you estimated. The app works out the training max and asks them; your message can say you have put it up for them to confirm.',
    REMEMBER_RULE,
    PLAYBOOK_PROMPT,
    'Reply ONLY with JSON: {"message": string (plain words, max 600 chars; finish your last sentence), "outside": boolean, "remember": [string], "setTm": [{"lift": string, "kg": number, "reps": number}] (optional, see above)}.',
    '',
    brief,
    '',
    past ? `This conversation so far:\n${past}` : '',
    `Lifter: ${question.slice(0, 1000)}`,
  ]
    .filter((l, idx, a) => l !== '' || a[idx - 1] !== '')
    .join('\n');
}

/** Story 29 (D-052, item 8): a starting training max Philip found in the lifter's message, computed by the app. */
export interface SetTmProposal {
  lift: LiftId;
  /** The hard set the lifter typed, in kg. */
  kg: number;
  reps: number;
  /** Computed here exactly as setup computes it (Epley, then the TM share). */
  tmKg: number;
}

export interface AskContext {
  /** Lifts with no training max yet (the brief lists them as "not set yet"). */
  blank: readonly LiftId[];
  /** The lifter's message this reply answers. */
  question: string;
}

const LB_PER_KG = 2.2046226218;

/** True when the lifter's message holds this number (as typed, kg or its lb equivalent within a pound). */
function typed(question: string, kg: number, reps: number): boolean {
  const nums = (question.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(',', '.')));
  const weightOk = nums.some((n) => Math.abs(n - kg) < 0.6 || Math.abs(n - kg * LB_PER_KG) < 1.1);
  return weightOk && nums.some((n) => n === reps);
}

/** setTm entries that pass every check: a known lift, blank today, numbers he typed, setup's ranges. */
export function parseSetTm(raw: unknown, ctx: AskContext | undefined): SetTmProposal[] {
  if (!ctx || typeof raw !== 'object' || raw === null) return [];
  const list = (raw as Record<string, unknown>).setTm;
  if (!Array.isArray(list)) return [];
  const out: SetTmProposal[] = [];
  for (const x of list) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    const lift = LIFTS.find((l) => l === o.lift);
    const kg = typeof o.kg === 'number' ? o.kg : NaN;
    const reps = typeof o.reps === 'number' ? o.reps : NaN;
    if (!lift || !ctx.blank.includes(lift) || out.some((p) => p.lift === lift)) continue;
    const est = tmFromSet(kg, reps);
    if (!est || !typed(ctx.question, kg, reps)) continue;
    out.push({ lift, kg, reps, tmKg: est.tm });
  }
  return out;
}

/** Story 31 (OBS-DF7381): the longest reply kept whole (the prompt asks for 600 chars; Gemini overshoots). */
export const ASK_REPLY_MAX = 1200;

/** Story 31 (OBS-DF7381): over the cap, cut at the last sentence end before it; never mid-word. */
export function fitReply(text: string, max: number = ASK_REPLY_MAX): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '), head.lastIndexOf('.\n'));
  if (end > max / 2) return head.slice(0, end + 1);
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : head).replace(/[,;:\s]+$/, '')}…`;
}

/** Story 31 (OBS-466B8D): old button names in a reply become today's ("Update goals"). */
export const fixButtonName = (text: string): string => text.replace(/Re-plan with Philip/gi, REPLAN_LABEL);

/** Philip's answer from a raw reply; null when there's no usable message. */
export function parseAskReply(raw: unknown, ctx?: AskContext): { message: string; outside: boolean; remember: string[]; setTm: SetTmProposal[] } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = (raw as Record<string, unknown>).message;
  const text = typeof m === 'string' ? fitReply(fixButtonName(m.replace(EMOJI, '').trim())) : '';
  if (!text) return null;
  // PB-0.3: advice from outside the playbook is flagged (Story 29: a tag, not a prefix).
  const { text: message, outside } = splitOutside(text, raw);
  if (!message) return null;
  return { message, outside, remember: parseRemember(raw), setTm: parseSetTm(raw, ctx) };
}
