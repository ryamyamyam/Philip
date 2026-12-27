/**
 * Story 37 (PB-5.9, owner approved 2026-12-25): the rest he actually takes, derived from the
 * `doneAt` stamps Story 23 already writes. Nothing new is stored and nothing is prescribed from this yet.
 *
 * Why it matters: menu sizing and the Focus capacity trade-offs assume the ordered rest (PB-5.6 — 120 s
 * compound accessory, 90 s isolation, 60 s calves and core). If his real rest runs well over that, every
 * menu Philip writes is quietly too long, which is consistent with sessions overrunning far enough that
 * Story 23 needed a "you forgot to end this workout" rescue at 2.5 hours. Owner decision 5: keep ordering
 * the science-based rest and size the session for his real pace, never coach him to rest less.
 *
 * The catch, and the point of phase 1: `doneAt` is when he *ticked* a set, not when it ended. A set logged
 * three sets late, a chat at the rack or a phone in a pocket all inflate a gap, so raw medians read long.
 * Everything here is filtered and counted, so the next story can see whether the numbers are worth using.
 */
import type { SessionExercise, WorkoutSession } from '../../db/types';

/**
 * Filters, in seconds. A gap longer than `maxSec` is not rest, it is him leaving; a run of gaps shorter
 * than `minSec` is one tick after another, catching the log up. Drawing the line somewhere is the job.
 */
export const PB_REST_ACTUAL = { minSec: 20, maxSec: 900 } as const;

/**
 * Story 40 (0.40.5): seconds as m:ss. Was written out three times -- the insight panel, the coach's
 * report and the stuck panel -- in three separate chunks. All three already import this module for the
 * rest data the number describes, so it lives here rather than in lib/format, which the first screen
 * loads.
 */
export const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export type RestKind = 'withinExercise' | 'betweenExercises' | 'supersetPartner';

export interface RestGap {
  kind: RestKind;
  seconds: number;
  /** The rest Philip ordered for the set the gap leads into, when it has one. */
  orderedSec: number | null;
  exerciseId: string;
  /** Left out of the medians, with the reason. */
  dropped: 'tooShort' | 'tooLong' | null;
}

export interface SessionRest {
  sessionId: string;
  date: string;
  gaps: RestGap[];
  /** First to last ticked set, in seconds; null when fewer than two sets carry a stamp. */
  spanSec: number | null;
  /** Of that span, the share spent in counted rest (0-1). */
  restShare: number | null;
  /** Sets with a `doneAt` stamp, against every done set: older logs carry none. */
  stamped: number;
  done: number;
}

interface Stamp {
  at: number;
  exerciseId: string;
  slot: string;
  orderedSec: number | null;
  pairWith: string | null;
}

const stampsOf = (s: WorkoutSession): Stamp[] => {
  const out: Stamp[] = [];
  for (const ex of s.exercises) {
    if (ex.skipped) continue;
    for (const a of ex.actual) {
      if (!a.done || a.doneAt === undefined) continue;
      const p = ex.prescription.find((x) => x.order === a.order);
      out.push({
        at: a.doneAt,
        exerciseId: ex.exerciseId,
        slot: String(ex.slot),
        orderedSec: p?.restSec ?? null,
        pairWith: (ex as SessionExercise).pairWith ? String((ex as SessionExercise).pairWith) : null,
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
};

/** One session's rest, as the stamps tell it. */
export function sessionRest(s: WorkoutSession): SessionRest {
  const stamps = stampsOf(s);
  const done = s.exercises.reduce((n, ex) => n + (ex.skipped ? 0 : ex.actual.filter((a) => a.done).length), 0);
  const gaps: RestGap[] = [];
  for (let i = 1; i < stamps.length; i++) {
    const prev = stamps[i - 1]!;
    const here = stamps[i]!;
    const seconds = Math.round((here.at - prev.at) / 1000);
    const kind: RestKind =
      prev.exerciseId === here.exerciseId
        ? 'withinExercise'
        : prev.pairWith === here.slot || here.pairWith === prev.slot
          ? 'supersetPartner'
          : 'betweenExercises';
    const dropped = seconds < PB_REST_ACTUAL.minSec ? 'tooShort' : seconds > PB_REST_ACTUAL.maxSec ? 'tooLong' : null;
    gaps.push({ kind, seconds, orderedSec: here.orderedSec, exerciseId: here.exerciseId, dropped });
  }
  const spanSec = stamps.length > 1 ? Math.round((stamps[stamps.length - 1]!.at - stamps[0]!.at) / 1000) : null;
  const counted = gaps.filter((g) => g.dropped === null).reduce((n, g) => n + g.seconds, 0);
  return {
    sessionId: s.id,
    date: s.date,
    gaps,
    spanSec,
    restShare: spanSec && spanSec > 0 ? Math.min(1, Math.round((counted / spanSec) * 100) / 100) : null,
    stamped: stamps.length,
    done,
  };
}

export interface RestSummary {
  kind: RestKind;
  /** Median of the counted gaps, in seconds. */
  medianSec: number | null;
  /** Median of what Philip ordered for the same sets, for the comparison that matters. */
  orderedMedianSec: number | null;
  counted: number;
  droppedShort: number;
  droppedLong: number;
}

const median = (xs: readonly number[]): number | null => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};

/** Ordered against actual, by kind, over any set of sessions. */
export function restByKind(sessions: readonly WorkoutSession[]): RestSummary[] {
  const all = sessions.filter((s) => s.status === 'done').flatMap((s) => sessionRest(s).gaps);
  return (['withinExercise', 'supersetPartner', 'betweenExercises'] as const).map((kind) => {
    const mine = all.filter((g) => g.kind === kind);
    const counted = mine.filter((g) => g.dropped === null);
    return {
      kind,
      medianSec: median(counted.map((g) => g.seconds)),
      orderedMedianSec: median(counted.map((g) => g.orderedSec).filter((v): v is number => v !== null)),
      counted: counted.length,
      droppedShort: mine.filter((g) => g.dropped === 'tooShort').length,
      droppedLong: mine.filter((g) => g.dropped === 'tooLong').length,
    };
  });
}

/** One exercise's ordered-against-actual rest, for the per-exercise view. */
export function restForExercise(sessions: readonly WorkoutSession[], exerciseId: string): RestSummary {
  const mine = sessions
    .filter((s) => s.status === 'done')
    .flatMap((s) => sessionRest(s).gaps)
    .filter((g) => g.exerciseId === exerciseId && g.kind !== 'betweenExercises');
  const counted = mine.filter((g) => g.dropped === null);
  return {
    kind: 'withinExercise',
    medianSec: median(counted.map((g) => g.seconds)),
    orderedMedianSec: median(counted.map((g) => g.orderedSec).filter((v): v is number => v !== null)),
    counted: counted.length,
    droppedShort: mine.filter((g) => g.dropped === 'tooShort').length,
    droppedLong: mine.filter((g) => g.dropped === 'tooLong').length,
  };
}

export interface RestCut {
  /**
   * Rests he ended himself, with the seconds still on the clock. Recorded from 0.37.5 on (`restCutSec`),
   * so a session logged before that reads as zero skips rather than as none taken.
   */
  skips: number;
  cutSec: number;
  /** Sets carrying the field at all: separates "never skipped" from "logged before we recorded it". */
  recorded: number;
  /**
   * The same thing inferred from the stamps, for the history that predates the field: a counted gap
   * shorter than what was ordered. Indicative only — a gap is when he ticked, not when the set ended,
   * and the `minSec` floor hides the hardest skips — so it reads low, never high.
   */
  derivedSkips: number;
  derivedCutSec: number;
}

/** Rest he cut short: recorded where we have it, inferred from the stamps where we don't. */
export function restCut(sessions: readonly WorkoutSession[]): RestCut {
  const done = sessions.filter((s) => s.status === 'done');
  let skips = 0;
  let cutSec = 0;
  let recorded = 0;
  for (const s of done) {
    for (const ex of s.exercises) {
      if (ex.skipped) continue;
      for (const a of ex.actual) {
        if (!a.done || a.restCutSec === undefined) continue;
        recorded++;
        if (a.restCutSec > 0) {
          skips++;
          cutSec += a.restCutSec;
        }
      }
    }
  }
  const short = done
    .flatMap((s) => sessionRest(s).gaps)
    .filter((g) => g.dropped === null && g.orderedSec !== null && g.seconds < g.orderedSec);
  return {
    skips,
    cutSec,
    recorded,
    derivedSkips: short.length,
    derivedCutSec: short.reduce((n, g) => n + (g.orderedSec! - g.seconds), 0),
  };
}
