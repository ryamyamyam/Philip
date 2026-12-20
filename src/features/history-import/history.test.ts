import { describe, expect, it } from 'vitest';
import { freshDb } from '../../test/helpers';
import { createBackup, parseBackup, restoreBackup } from '../../lib/backup';
import { addTm, updateTrainingProgram } from '../../db/repo';
import { csvCells, HistoryCsvError, parseHistoryCsv } from './parse';
import { summarize } from './summary';
import { allTimeBests } from './store';
import { histStrings } from './internal/i18n';

const CSV = [
  'type,date,name,exerciseId,lift,kg,reps,perHand,assist',
  'set,2025-07-15,槓鈴臥推,bench,bench,77.2,10,,',
  'set,2025-07-15,槓鈴臥推,bench,bench,90,3,,',
  'set,2025-07-15,啞鈴肩推,,,25,10,1,',
  'set,2025-07-16,引體向上（機械）,pull-up,,47,10,,1',
  'set,2025-07-16,"Name, with comma",,,40,8,,',
  'set,bad-date,x,,,1,1,,',
  'pr,2026-07-30,,,bench,110,1,,',
  'pr,2025-12-13,injured,,ohp,52.5,1,,',
  'pr,2025-08-02,,,ohp,58,1,,',
].join('\n');

describe('Story 32 past-training CSV', () => {
  it('splits quoted cells', () => {
    expect(csvCells('a,"b, c","d ""e"""')).toEqual(['a', 'b, c', 'd "e"']);
  });
  it('groups sets by day and exercise, keeps unknown names, skips bad rows', () => {
    const { history, skipped } = parseHistoryCsv(CSV, 'h.csv', 1);
    expect(skipped).toBe(1);
    expect(history.sessions).toHaveLength(2);
    const d1 = history.sessions[0]!;
    expect(d1.exercises[0]).toMatchObject({ name: '槓鈴臥推', exerciseId: 'bench', lift: 'bench', sets: [[77.2, 10], [90, 3]] });
    expect(d1.exercises[1]).toMatchObject({ exerciseId: null, lift: null, perHand: true });
    expect(history.sessions[1]!.exercises[0]).toMatchObject({ assist: true, lift: null });
    expect(history.sessions[1]!.exercises[1]!.name).toBe('Name, with comma');
    expect(history.prs.map((p) => p.kg)).toEqual([58, 52.5, 110]);
  });
  it('refuses a file in another format', () => {
    expect(() => parseHistoryCsv('date,kg\n2025-01-01,1', 'x', 1)).toThrow(HistoryCsvError);
    expect(() => parseHistoryCsv('', 'x', 1)).toThrow(HistoryCsvError);
  });
  it('sums up: best estimate per year, tested PRs, all-time best', () => {
    const { history } = parseHistoryCsv(CSV, 'h.csv', 1);
    const s = summarize(history);
    expect(s.sets).toBe(5);
    expect(s.lifts.bench.years).toEqual([{ year: '2025', kg: 103 }]);
    expect(s.unmapped.map((u) => u.name)).toContain('啞鈴肩推');
    expect(allTimeBests(history)).toEqual({ bench: { kg: 110, date: '2026-07-30' }, ohp: { kg: 58, date: '2025-08-02' } });
  });
  it('copy has no emoji', () => {
    for (const v of Object.values(histStrings)) expect(v).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('Story 32 backup round trip', () => {
  it('keeps the imported history, a fitted session and "didn\'t feel it"', async () => {
    const a = await freshDb();
    const { history } = parseHistoryCsv(CSV, 'h.csv', 1);
    await updateTrainingProgram({ currentCycle: 1 }, a).catch(() => undefined);
    await addTm({ lift: 'bench', tmKg: 90, effectiveCycle: 1, reason: 'setup' }, a).catch(() => undefined);
    await a.meta.put({ key: 'historyImport', value: history });
    await a.workoutSessions.put({
      id: 'w1', date: '2026-12-20', cycle: 1, block: 'B', week: 3, day: 2, status: 'done', estMinutes: 30, startedAt: 1, finishedAt: 2,
      fit: { minutes: 35, low: true },
      exercises: [{ slot: 'A2', exerciseId: 'incline-db-press', swappedFrom: null, note: '', prescription: [], actual: [], feltOff: true, restMore: 2 }],
    });
    const file = parseBackup(JSON.stringify(await createBackup(a))).file;
    expect(file.data.training?.history?.sessions).toHaveLength(2);
    const b = await freshDb();
    await restoreBackup(b, file, 'replace');
    expect((await b.meta.get('historyImport'))?.value).toEqual(history);
    const w = await b.workoutSessions.get('w1');
    expect(w?.fit).toEqual({ minutes: 35, low: true });
    expect(w?.exercises[0]).toMatchObject({ feltOff: true, restMore: 2 });
  });
});
