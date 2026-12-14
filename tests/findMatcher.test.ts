import { describe, expect, it } from 'vitest';
import { countMatchesInText } from '../src/shared/findMatcher';

describe('findMatcher', () => {
  const sample = 'Zenith is fast. zenith-browser makes Zenith faster than zen.';

  it('supports case-insensitive and case-sensitive search', () => {
    expect(
      countMatchesInText(sample, {
        query: 'zenith',
        matchCase: false,
        wholeWord: false,
        regex: false,
        highlightAll: true,
      }),
    ).toBe(3);

    expect(
      countMatchesInText(sample, {
        query: 'Zenith',
        matchCase: true,
        wholeWord: false,
        regex: false,
        highlightAll: true,
      }),
    ).toBe(2);
  });

  it('supports whole-word and regex matching', () => {
    expect(
      countMatchesInText(sample, {
        query: 'zen',
        matchCase: false,
        wholeWord: true,
        regex: false,
        highlightAll: true,
      }),
    ).toBe(1);

    expect(
      countMatchesInText(sample, {
        query: 'fast(er)?',
        matchCase: false,
        wholeWord: false,
        regex: true,
        highlightAll: true,
      }),
    ).toBe(2);
  });
});
