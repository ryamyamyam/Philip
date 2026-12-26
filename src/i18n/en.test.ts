import { describe, expect, it } from 'vitest';
import { en } from './en';

// D-023 guardrail: copy is words only — no emoji in sentences, dialog bars, toasts, banners or buttons.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{231A}\u{231B}\u{23E9}-\u{23FA}]/u;

describe('D-023 no emoji in copy', () => {
  it('has no emoji in any string', () => {
    const offenders = Object.entries(en).filter(([, v]) => EMOJI.test(v));
    expect(offenders).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 11 goal pack', async () => {
  const { goalStrings } = await import('./goal');
  it('has no emoji in any string', () => {
    expect(Object.entries(goalStrings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 16 playbook pack', async () => {
  const { playbookStrings } = await import('./playbook');
  it('has no emoji in any string', () => {
    expect(Object.entries(playbookStrings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 17 and 18 packs', async () => {
  const { s17Strings } = await import('./s17');
  const { s22Strings } = await import('./s22');
  const { s27Strings } = await import('./s27');
  const { s31Strings } = await import('./s31');
  const { s33Strings } = await import('./s33');
  const { s33RirStrings } = await import('./s33rir');
  const { s33CardioStrings } = await import('./s33cardio');
  const { s33SessionStrings } = await import('./s33session');
  const { checkinWordStrings } = await import('./checkinWords');
  const { s18Strings } = await import('./s18');
  const { cues } = await import('./cues');
  it('has no emoji in any string', () => {
    expect(Object.entries({ ...s17Strings, ...s18Strings, ...s22Strings, ...s27Strings, ...s31Strings, ...s33Strings, ...s33RirStrings, ...s33CardioStrings, ...s33SessionStrings, ...checkinWordStrings, ...cues }).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 20 pack', async () => {
  const { s20Strings } = await import('./s20');
  it('has no emoji in any string', () => {
    expect(Object.entries(s20Strings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 21 pack', async () => {
  const { s21Strings } = await import('./s21');
  it('has no emoji in any string', () => {
    expect(Object.entries(s21Strings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 23 pack', async () => {
  const { s23Strings } = await import('./s23');
  const { gymStrings } = await import('./gyms');
  it('has no emoji in any string', () => {
    expect(Object.entries({ ...s23Strings, ...gymStrings }).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 24 packs', async () => {
  const { lazyStrings } = await import('./lazyEn');
  const { s24Strings } = await import('./s24');
  it('has no emoji in any string', () => {
    expect(Object.entries({ ...lazyStrings, ...s24Strings }).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 35 pack', async () => {
  const { s35Strings } = await import('./s35');
  it('has no emoji in any string', () => {
    expect(Object.entries(s35Strings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 36 pack', async () => {
  const { s36Strings } = await import('./s36');
  it('has no emoji in any string', () => {
    expect(Object.entries(s36Strings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 37 pack', async () => {
  const { s37Strings } = await import('./s37');
  it('has no emoji in any string', () => {
    expect(Object.entries(s37Strings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});

describe('D-023 no emoji in the Story 26 pack', async () => {
  const { calibrateStrings } = await import('./calibrate');
  it('has no emoji in any string', () => {
    expect(Object.entries(calibrateStrings).filter(([, v]) => EMOJI.test(v))).toEqual([]);
  });
});
