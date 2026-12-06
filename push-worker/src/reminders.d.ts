// Types for the app's contract test (src/services/reminders.test.ts). The Worker itself is plain JS.
export interface Line {
  title: string;
  body: string;
}
export interface ReminderConfig {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
  tz: string;
  silent: boolean;
  meals: { on: boolean; nag: boolean; times: Record<string, string>; lines: Record<string, { first: Line; nag: Line }> };
  workout: { on: boolean; line: Line };
}
export interface ReminderState {
  logged?: Record<string, string[]>;
  sent?: string[];
  workoutAt?: number | null;
}
export function checkConfig(body: unknown): ReminderConfig;
export function due(config: ReminderConfig, state: ReminderState, now: number): { send: (Line & { key: string; tag: string; url: string })[]; next: number | null };
