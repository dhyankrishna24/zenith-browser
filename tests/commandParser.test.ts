import { describe, expect, it } from 'vitest';
import { DEFAULT_BANGS, resolveCommandInput } from '../src/shared/configSchema';
import type { TabItem } from '../src/shared/types';

const SAMPLE_TABS: TabItem[] = [
  {
    id: 'tab-1',
    title: 'Spotify – Web Player',
    url: 'https://open.spotify.com',
    favicon: undefined,
    spaceId: 'space-personal',
    isPinned: true,
    folderId: null,
    isUnloaded: false,
    isLoading: false,
    isAudible: true,
    isMuted: false,
    lastActiveAt: 1,
    canGoBack: false,
    canGoForward: false,
  },
  {
    id: 'tab-2',
    title: 'Zenith Repository',
    url: 'https://github.com/zenith/browser',
    spaceId: 'space-work',
    isPinned: false,
    folderId: null,
    isUnloaded: true,
    isLoading: false,
    isAudible: false,
    isMuted: false,
    lastActiveAt: 2,
    canGoBack: false,
    canGoForward: false,
  },
];

describe('resolveCommandInput', () => {
  it('resolves @YouTube and @Wikipedia bangs', () => {
    const yt = resolveCommandInput(
      '@YouTube lo-fi beats',
      SAMPLE_TABS,
      DEFAULT_BANGS,
      'https://duckduckgo.com/?q=%s',
    );
    expect(yt).toEqual({
      kind: 'navigate',
      url: 'https://www.youtube.com/results?search_query=lo-fi%20beats',
      label: 'Search YouTube',
    });

    const wiki = resolveCommandInput(
      '@wiki Rust programming',
      SAMPLE_TABS,
      DEFAULT_BANGS,
      'https://duckduckgo.com/?q=%s',
    );
    expect(wiki).toEqual({
      kind: 'navigate',
      url: 'https://en.wikipedia.org/w/index.php?search=Rust%20programming',
      label: 'Search Wikipedia',
    });
  });

  it('filters existing tabs with @Tabs', () => {
    const res = resolveCommandInput(
      '@Tabs spotify',
      SAMPLE_TABS,
      DEFAULT_BANGS,
      'https://duckduckgo.com/?q=%s',
    );
    expect(res.kind).toBe('tabs');
    if (res.kind === 'tabs') {
      expect(res.matches).toHaveLength(1);
      expect(res.matches[0].id).toBe('tab-1');
    }
  });

  it('upgrades http domains to https when httpsOnly is enabled while keeping localhost http', () => {
    const domain = resolveCommandInput(
      'http://example.com/docs',
      SAMPLE_TABS,
      DEFAULT_BANGS,
      'https://duckduckgo.com/?q=%s',
      true,
    );
    expect(domain).toEqual({ kind: 'navigate', url: 'https://example.com/docs' });

    const local = resolveCommandInput(
      'localhost:3000',
      SAMPLE_TABS,
      DEFAULT_BANGS,
      'https://duckduckgo.com/?q=%s',
      true,
    );
    expect(local).toEqual({ kind: 'navigate', url: 'http://localhost:3000' });
  });

  it('routes about:config and zenith://config to internal config view', () => {
    const res = resolveCommandInput(
      'about:config',
      SAMPLE_TABS,
      DEFAULT_BANGS,
      'https://duckduckgo.com/?q=%s',
    );
    expect(res).toEqual({ kind: 'internal', route: 'config', rawUrl: 'zenith://config' });
  });
});
