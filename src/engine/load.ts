import { MAX_FILE_BYTES } from '../constants';
import type { StoryError } from '../types/filing';

export type LoadResult =
  | { ok: true; value: unknown; byteLength: number }
  | { ok: false; error: StoryError };

export function byteLengthOf(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** Parse pasted or uploaded text. No DOM or file-system access. */
export function parseJsonText(text: string): LoadResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: {
        code: 'empty-input',
        title: 'Nothing to read yet',
        message: 'Paste a filings JSON file or choose one from your device.',
        details: [],
      },
    };
  }

  const byteLength = byteLengthOf(text);
  if (byteLength > MAX_FILE_BYTES) {
    const mb = (byteLength / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: {
        code: 'too-large',
        title: 'This file is too large',
        message: `The limit is 2 MB and this input is about ${mb} MB.`,
        details: ['Try a smaller export of the same filings.'],
      },
    };
  }

  try {
    return { ok: true, value: JSON.parse(trimmed) as unknown, byteLength };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'The text could not be parsed.';
    return {
      ok: false,
      error: {
        code: 'invalid-json',
        title: 'That is not valid JSON',
        message: 'Check for a missing comma, quote or closing bracket, then try again.',
        details: [reason.slice(0, 180)],
      },
    };
  }
}
