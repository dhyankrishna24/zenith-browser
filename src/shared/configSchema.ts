import type {
  ConfigEntryMeta,
  ConfigMap,
  SearchShortcut,
  ShortcutMap,
  TabItem,
} from './types';

export const CONFIG_SCHEMA: ConfigEntryMeta[] = [
  {
    key: 'browser.adblock.enabled',
    type: 'boolean',
    defaultValue: true,
    description: 'Enable Brave adblock-rust engine for network and cosmetic filtering.',
  },
  {
    key: 'browser.adblock.spotifyRules',
    type: 'boolean',
    defaultValue: true,
    description: 'Enable enhanced Spotify Web Player audio/banner ad-blocking rules.',
  },
  {
    key: 'browser.ui.transparentBorders',
    type: 'boolean',
    defaultValue: true,
    description: 'Use transparent/vibrancy window shell borders inspired by Zen Browser.',
  },
  {
    key: 'browser.ui.spaceAccentGlow',
    type: 'boolean',
    defaultValue: true,
    description: 'Tint the Compass/Zen sidebar border with the active Space color.',
  },
  {
    key: 'browser.ui.sidebarWidth',
    type: 'number',
    defaultValue: 256,
    description: 'Expanded width in pixels of the vertical tab sidebar.',
  },
  {
    key: 'browser.ui.sidebarAutoCollapse',
    type: 'boolean',
    defaultValue: false,
    description: 'Collapse vertical tabs to icon rail until hovered.',
  },
  {
    key: 'browser.ui.topBarAutoHide',
    type: 'boolean',
    defaultValue: false,
    description: 'Collapse top bar for maximum vertical webpage space.',
  },
  {
    key: 'browser.newtab.mode',
    type: 'select',
    defaultValue: 'floating',
    options: ['floating', 'page'],
    description: 'Open floating command bar or full new tab page on New Tab.',
  },
  {
    key: 'browser.search.defaultEngine',
    type: 'string',
    defaultValue: 'https://duckduckgo.com/?q=%s',
    description: 'Default search URL template (%s replaced by query).',
  },
  {
    key: 'browser.tabs.hoverPreview',
    type: 'boolean',
    defaultValue: true,
    description: 'Show live tab preview card when hovering vertical tabs.',
  },
  {
    key: 'browser.tabs.autoUnloadMinutes',
    type: 'number',
    defaultValue: 30,
    description: 'Minutes of inactivity before hibernating background tabs (0 disables).',
  },
  {
    key: 'browser.pdf.theme',
    type: 'select',
    defaultValue: 'dark',
    options: ['auto', 'light', 'dark', 'sepia'],
    description: 'Obsidian-style PDF viewer theme mode.',
  },
  {
    key: 'browser.touch.enhancedTargets',
    type: 'boolean',
    defaultValue: false,
    description: 'Increase tab and button hit targets for touchscreens.',
  },
  {
    key: 'browser.security.httpsOnly',
    type: 'boolean',
    defaultValue: true,
    description: 'Automatically upgrade plain http:// navigations to https://.',
  },
];

export const DEFAULT_CONFIG: ConfigMap = Object.fromEntries(
  CONFIG_SCHEMA.map((entry) => [entry.key, entry.defaultValue]),
);

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  newTab: 'Mod+T',
  toggleCommandBar: 'Mod+Space',
  closeTab: 'Mod+W',
  reopenTab: 'Mod+Shift+T',
  toggleSidebar: 'Mod+B',
  toggleTopBar: 'Mod+Shift+B',
  focusUrl: 'Mod+L',
  findInPage: 'Mod+F',
  toggleZapper: 'Mod+Shift+X',
  toggleDevTools: 'F12',
  unloadTab: 'Mod+Shift+U',
  tabSearch: 'Mod+Shift+A',
  openDownloads: 'Mod+J',
  openConfig: 'Mod+,',
  reloadTab: 'Mod+R',
  toggleSplitView: 'Mod+Shift+S',
};

export const DEFAULT_BANGS: SearchShortcut[] = [
  {
    bang: '@YouTube',
    aliases: ['@yt', '@youtube'],
    label: 'Search YouTube',
    urlTemplate: 'https://www.youtube.com/results?search_query=%s',
  },
  {
    bang: '@Wikipedia',
    aliases: ['@wiki', '@wikipedia', '@w'],
    label: 'Search Wikipedia',
    urlTemplate: 'https://en.wikipedia.org/w/index.php?search=%s',
  },
  {
    bang: '@GitHub',
    aliases: ['@gh', '@github'],
    label: 'Search GitHub',
    urlTemplate: 'https://github.com/search?q=%s',
  },
  {
    bang: '@MDN',
    aliases: ['@mdn'],
    label: 'Search MDN Web Docs',
    urlTemplate: 'https://developer.mozilla.org/en-US/search?q=%s',
  },
  {
    bang: '@Google',
    aliases: ['@g', '@google'],
    label: 'Search Google',
    urlTemplate: 'https://www.google.com/search?q=%s',
  },
];

export type CommandResolution =
  | { kind: 'tabs'; query: string; matches: TabItem[] }
  | { kind: 'navigate'; url: string; label?: string }
  | { kind: 'internal'; route: 'newtab' | 'config' | 'pdf'; rawUrl: string };

export function resolveCommandInput(
  rawInput: string,
  tabs: TabItem[],
  bangs: SearchShortcut[],
  defaultSearchTemplate: string,
  httpsOnly = true,
): CommandResolution {
  const input = rawInput.trim();
  if (!input) {
    return { kind: 'internal', route: 'newtab', rawUrl: 'zenith://newtab' };
  }

  if (input.startsWith('zenith://')) {
    if (input.startsWith('zenith://config') || input === 'about:config') {
      return { kind: 'internal', route: 'config', rawUrl: 'zenith://config' };
    }
    if (input.startsWith('zenith://pdf')) {
      return { kind: 'internal', route: 'pdf', rawUrl: input };
    }
    return { kind: 'internal', route: 'newtab', rawUrl: 'zenith://newtab' };
  }

  if (input === 'about:config') {
    return { kind: 'internal', route: 'config', rawUrl: 'zenith://config' };
  }

  // Handle @Tabs <query>
  if (/^@tabs(\s|$)/i.test(input)) {
    const query = input.replace(/^@tabs\s*/i, '').trim().toLowerCase();
    const matches = tabs.filter(
      (t) =>
        !query ||
        t.title.toLowerCase().includes(query) ||
        t.url.toLowerCase().includes(query),
    );
    return { kind: 'tabs', query, matches };
  }

  // Handle @Bang <query>
  const spaceIdx = input.search(/\s+/);
  const token = (spaceIdx === -1 ? input : input.slice(0, spaceIdx)).toLowerCase();
  const rest = spaceIdx === -1 ? '' : input.slice(spaceIdx).trim();

  for (const shortcut of bangs) {
    const triggers = [shortcut.bang.toLowerCase(), ...shortcut.aliases.map((a) => a.toLowerCase())];
    if (triggers.includes(token)) {
      const target = shortcut.urlTemplate.replace('%s', encodeURIComponent(rest));
      return { kind: 'navigate', url: target, label: shortcut.label };
    }
  }

  // Direct URL detection
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(input);
  if (hasScheme) {
    if (httpsOnly && input.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(input)) {
      return { kind: 'navigate', url: `https://${input.slice(7)}` };
    }
    return { kind: 'navigate', url: input };
  }

  const looksLikeLocalhost = /^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(input);
  if (looksLikeLocalhost) {
    return { kind: 'navigate', url: `http://${input}` };
  }

  const looksLikeDomain = !/\s/.test(input) && /\.[a-zA-Z]{2,}(\/|$)/.test(input);
  if (looksLikeDomain) {
    return { kind: 'navigate', url: `${httpsOnly ? 'https' : 'http'}://${input}` };
  }

  // Fallback to default search engine
  return {
    kind: 'navigate',
    url: defaultSearchTemplate.replace('%s', encodeURIComponent(input)),
  };
}
