import type { Severity, Unit } from './types/filing';

export const APP_NAME = 'FileSure';

/** Upload and paste limit: 2 MB. */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

export const UNIT_MULTIPLIER: Record<Unit, number> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

export const UNIT_LABELS: Record<Unit, string> = {
  rupees: 'rupees',
  lakhs: 'lakhs',
  crores: 'crores',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  check: 'Check',
  note: 'Note',
  info: 'Info',
};

/** The single hue used across the page, including chart fills and hatching. */
export const PLUM = {
  plum900: '#2A1038',
  plum700: '#6B2C8A',
  plum500: '#9A63B5',
  muted: '#6E5F76',
  plum100: '#F1EAF4',
  surface: '#FAF8FB',
  white: '#FFFFFF',
} as const;

export const REVENUE_GRADIENT =
  'linear-gradient(135deg, #2A1038 0%, #6B2C8A 61.8%, #9A63B5 100%)';

export const DEFAULT_FICTIONAL_NOTE = 'This company and every figure are made up.';
