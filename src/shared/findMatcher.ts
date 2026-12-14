import type { FindOptions } from './types';

export function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildFindRegex(options: FindOptions): RegExp | null {
  if (!options.query) return null;
  let pattern = options.regex ? options.query : escapeRegExp(options.query);
  if (options.wholeWord) {
    pattern = `\\b(?:${pattern})\\b`;
  }
  const flags = options.matchCase ? 'g' : 'gi';
  try {
    return new RegExp(pattern, flags);
  } catch {
    return null;
  }
}

export function countMatchesInText(text: string, options: FindOptions): number {
  const regex = buildFindRegex(options);
  if (!regex) return 0;
  let count = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    count += 1;
    if (match[0].length === 0) {
      regex.lastIndex += 1;
    }
  }
  return count;
}
