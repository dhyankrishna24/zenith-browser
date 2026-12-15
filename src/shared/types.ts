export type PdfTheme = 'auto' | 'light' | 'dark' | 'sepia';

export type NewTabMode = 'page' | 'floating';

export type ResponsivePreset = 'desktop' | 'tablet' | 'mobile' | 'custom';

export interface SpaceItem {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface TabItem {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  spaceId: string;
  isPinned: boolean;
  folderId: string | null;
  isUnloaded: boolean;
  isLoading: boolean;
  isAudible: boolean;
  isMuted: boolean;
  previewDataUrl?: string;
  lastActiveAt: number;
  canGoBack: boolean;
  canGoForward: boolean;
}

export interface TabFolder {
  id: string;
  name: string;
  color: string;
  spaceId: string;
  isCollapsed: boolean;
}

export interface DownloadItem {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  totalBytes: number;
  receivedBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
}

export interface ExtensionInfo {
  id: string;
  name: string;
  version: string;
  path: string;
  enabled: boolean;
}

export interface SearchShortcut {
  bang: string;
  aliases: string[];
  label: string;
  urlTemplate: string;
}

export type HotkeyAction =
  | 'newTab'
  | 'toggleCommandBar'
  | 'closeTab'
  | 'reopenTab'
  | 'toggleSidebar'
  | 'toggleTopBar'
  | 'focusUrl'
  | 'findInPage'
  | 'toggleZapper'
  | 'toggleDevTools'
  | 'unloadTab'
  | 'tabSearch'
  | 'openDownloads'
  | 'openConfig'
  | 'reloadTab'
  | 'toggleSplitView';

export type ShortcutMap = Record<HotkeyAction, string>;

export type ConfigValue = string | number | boolean;

export type ConfigMap = Record<string, ConfigValue>;

export interface ConfigEntryMeta {
  key: string;
  type: 'boolean' | 'number' | 'string' | 'select';
  defaultValue: ConfigValue;
  description: string;
  options?: string[];
}

export interface PerfMetrics {
  totalMemoryMb: number;
  activeTabMemoryMb: number;
  activeTabCpuPercent: number;
  loadedTabs: number;
  unloadedTabs: number;
  blockedCount: number;
  adblockEngine: 'native-rust' | 'js-fallback';
}

export interface FindOptions {
  query: string;
  matchCase: boolean;
  wholeWord: boolean;
  regex: boolean;
  highlightAll: boolean;
}

export interface FindStatus {
  activeMatchOrdinal: number;
  matches: number;
}

export interface BrowserStateSnapshot {
  spaces: SpaceItem[];
  activeSpaceId: string;
  tabs: TabItem[];
  folders: TabFolder[];
  activeTabId: string | null;
  splitTabId: string | null;
  peekUrl: string | null;
  downloads: DownloadItem[];
  extensions: ExtensionInfo[];
  config: ConfigMap;
  shortcuts: ShortcutMap;
  bangs: SearchShortcut[];
  perf: PerfMetrics;
  sidebarCollapsed: boolean;
  topBarCollapsed: boolean;
  zapperActive: boolean;
  responsivePreset: ResponsivePreset;
  customViewport: { width: number; height: number };
}
