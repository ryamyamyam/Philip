/**
 * OBS-46BCAD: which collapsible groups are open in this run of the app (not stored). Lives outside the
 * lazy screens so other screens can open a group before navigating there. Story 18 (D-041): Progress
 * uses the same groups and the same rule (closed until tapped, open while the app runs).
 */
export type SettingsGroupId =
  /** Story 40 (0.40.1): the master switch for six screens' worth of surface, so it sits first. */
  | 'settings-extras'
  | 'settings-meals'
  | 'settings-training'
  | 'settings-ai'
  | 'settings-app'
  /** Story 40 (0.40.1): split out of `settings-app`, which held four unrelated things. */
  | 'settings-help'
  | 'settings-data';
export type ProgressGroupId = 'progress-body' | 'progress-strength' | 'progress-goals' | 'progress-estimate';
export type GroupId = SettingsGroupId | ProgressGroupId;

export const openSettingsGroups = new Set<GroupId>();

/** Call before navigate('settings') / navigate('progress') to land with that group open. */
export function openSettingsGroup(id: GroupId): void {
  openSettingsGroups.add(id);
}

/** Story 29 (D-052, item 6): a card Settings scrolls to when it opens (then forgets). */
export type SettingsCardId = 'brain';
let focusCard: SettingsCardId | null = null;
export function focusSettingsCard(id: SettingsCardId): void {
  focusCard = id;
  // Story 33: the brain sits inside Philip & AI, so that group has to be open before Settings
  // renders -- otherwise the card would be scrolled to while the group still hides it.
  if (id === 'brain') openSettingsGroups.add('settings-ai');
}
export function takeSettingsFocus(): SettingsCardId | null {
  const id = focusCard;
  focusCard = null;
  return id;
}
