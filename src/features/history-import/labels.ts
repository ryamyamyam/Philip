/** Story 32 (D-055): the words the Strength charts use for the all-time best line (public entry). */
import { th } from './internal/i18n';

export const bestLabel = (w: string): string => th('bestLabel', { w });
export const bestCaption = (w: string, date: string): string => th('bestCaption', { w, date });
export const bestLegend = (): string => th('bestLegend');
