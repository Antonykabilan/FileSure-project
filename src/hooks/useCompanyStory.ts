import { useCallback, useState } from 'react';
import sampleText from '../data/filings.json?raw';
import { buildStory } from '../engine/buildStory';
import type { Story, StoryBuildResult, StoryError } from '../types/filing';

const SAMPLE_TEXT = sampleText;
const INITIAL_RESULT = buildStory(SAMPLE_TEXT);
const INITIAL_STORY: Story | null = INITIAL_RESULT.ok ? INITIAL_RESULT.story : null;
const INITIAL_ERROR: StoryError | null = INITIAL_RESULT.ok ? null : INITIAL_RESULT.error;

export interface CompanyStoryState {
  story: Story | null;
  error: StoryError | null;
  isSample: boolean;
  sourceLabel: string;
  applyText: (text: string, label?: string) => StoryBuildResult;
  reset: () => void;
}

/**
 * The story is memoised in state: it is rebuilt only when the user submits a
 * new file or resets, never on ordinary React re-renders. A failed upload
 * leaves the last good story in state while the error is shown.
 */
export function useCompanyStory(): CompanyStoryState {
  const [story, setStory] = useState<Story | null>(INITIAL_STORY);
  const [error, setError] = useState<StoryError | null>(INITIAL_ERROR);
  const [isSample, setIsSample] = useState(true);
  const [sourceLabel, setSourceLabel] = useState('Sample file');

  const applyText = useCallback((text: string, label = 'Pasted JSON'): StoryBuildResult => {
    const result = buildStory(text);
    if (result.ok) {
      const showingSample = text === SAMPLE_TEXT;
      setStory(result.story);
      setError(null);
      setIsSample(showingSample);
      setSourceLabel(showingSample ? 'Sample file' : label);
    } else {
      setError(result.error);
    }
    return result;
  }, []);

  const reset = useCallback(() => {
    if (INITIAL_STORY) setStory(INITIAL_STORY);
    setError(INITIAL_ERROR);
    setIsSample(true);
    setSourceLabel('Sample file');
  }, []);

  return { story, error, isSample, sourceLabel, applyText, reset };
}
