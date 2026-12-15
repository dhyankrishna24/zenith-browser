import type {
  BrowserStateSnapshot,
  ConfigValue,
  FindOptions,
  FindStatus,
  HotkeyAction,
  ResponsivePreset,
  SearchShortcut,
} from '@shared/types';

export interface ZenithBridge {
  getState: () => Promise<BrowserStateSnapshot>;
  onState: (cb: (state: BrowserStateSnapshot) => void) => () => void;
  onFindStatus: (cb: (status: FindStatus) => void) => () => void;

  createSpace: (name: string, color: string, icon?: string) => Promise<void>;
  switchSpace: (spaceId: string) => Promise<void>;
  deleteSpace: (spaceId: string) => Promise<void>;

  createTab: (url?: string, options?: { folderId?: string | null; isPinned?: boolean; spaceId?: string }) => Promise<void>;
  switchTab: (tabId: string) => Promise<void>;
  closeTab: (tabId: string) => Promise<void>;
  reopenClosedTab: () => Promise<void>;
  navigate: (url: string, tabId?: string) => Promise<void>;
  goBack: () => Promise<void>;
  goForward: () => Promise<void>;
  reload: () => Promise<void>;
  togglePinTab: (tabId: string) => Promise<void>;
  toggleMuteTab: (tabId: string) => Promise<void>;
  moveTabToFolder: (tabId: string, folderId: string | null) => Promise<void>;
  unloadTab: (tabId: string) => Promise<void>;
  hibernateInactiveTabs: () => Promise<void>;

  setSplitTab: (tabId: string) => Promise<void>;
  openPeek: (url: string) => Promise<void>;
  closePeek: () => Promise<void>;
  promotePeekToTab: () => Promise<void>;

  createFolder: (name: string, color: string) => Promise<void>;
  toggleFolderCollapse: (folderId: string) => Promise<void>;

  setSidebarCollapsed: (collapsed: boolean) => Promise<void>;
  setTopBarCollapsed: (collapsed: boolean) => Promise<void>;
  setOverlayActive: (active: boolean) => Promise<void>;
  setLayoutInsets: (insets: { sidebarWidth: number; topBarHeight: number }) => Promise<void>;

  findInPage: (options: FindOptions, forward?: boolean) => Promise<FindStatus>;
  stopFind: () => Promise<void>;

  toggleDevTools: () => Promise<void>;
  toggleZapper: () => Promise<void>;
  setResponsivePreset: (preset: ResponsivePreset, custom?: { width: number; height: number }) => Promise<void>;

  setConfigValue: (key: string, value: ConfigValue) => Promise<void>;
  setShortcut: (action: HotkeyAction, accel: string) => Promise<void>;
  setBangs: (bangs: SearchShortcut[]) => Promise<void>;

  installUnpackedExtension: () => Promise<void>;
  toggleExtension: (id: string, enabled: boolean) => Promise<void>;
  openDownloadFile: (savePath: string) => Promise<void>;
  windowControl: (cmd: 'minimize' | 'maximize' | 'close') => Promise<void>;
}

function cefRpc<T = unknown>(method: string, args: Record<string, unknown> = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!window.cefQuery) {
      reject(new Error('CEF message router is not available'));
      return;
    }
    window.cefQuery({
      request: JSON.stringify({ method, args }),
      persistent: false,
      onSuccess: (response) => {
        if (response === 'ok') {
          resolve(undefined as T);
          return;
        }
        try {
          resolve(JSON.parse(response) as T);
        } catch {
          resolve(response as T);
        }
      },
      onFailure: (_code, message) => {
        reject(new Error(message));
      },
    });
  });
}

export function installCefBridge(): void {
  const stateListeners = new Set<(state: BrowserStateSnapshot) => void>();
  const findListeners = new Set<(status: FindStatus) => void>();

  window.__zenithOnState = (rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson) as BrowserStateSnapshot;
      for (const cb of stateListeners) cb(parsed);
    } catch {
      // Ignore malformed push
    }
  };

  window.__zenithOnFindStatus = (status: FindStatus) => {
    for (const cb of findListeners) cb(status);
  };

  window.zenith = {
    getState: () => cefRpc<BrowserStateSnapshot>('getState'),
    onState: (cb) => {
      stateListeners.add(cb);
      return () => stateListeners.delete(cb);
    },
    onFindStatus: (cb) => {
      findListeners.add(cb);
      return () => findListeners.delete(cb);
    },

    createSpace: (name, color, icon = 'compass') => cefRpc('createSpace', { name, color, icon }),
    switchSpace: (spaceId) => cefRpc('switchSpace', { spaceId }),
    deleteSpace: (spaceId) => cefRpc('deleteSpace', { spaceId }),

    createTab: (url, options) =>
      cefRpc('createTab', {
        url,
        folderId: options?.folderId ?? '',
        isPinned: options?.isPinned ?? false,
        spaceId: options?.spaceId ?? '',
      }),
    switchTab: (tabId) => cefRpc('switchTab', { tabId }),
    closeTab: (tabId) => cefRpc('closeTab', { tabId }),
    reopenClosedTab: () => cefRpc('reopenClosedTab'),
    navigate: (url, tabId) => cefRpc('navigate', { url, tabId: tabId ?? '' }),
    goBack: () => cefRpc('goBack'),
    goForward: () => cefRpc('goForward'),
    reload: () => cefRpc('reload'),
    togglePinTab: (tabId) => cefRpc('togglePinTab', { tabId }),
    toggleMuteTab: (tabId) => cefRpc('toggleMuteTab', { tabId }),
    moveTabToFolder: (tabId, folderId) => cefRpc('moveTabToFolder', { tabId, folderId }),
    unloadTab: (tabId) => cefRpc('unloadTab', { tabId }),
    hibernateInactiveTabs: () => cefRpc('hibernateInactiveTabs'),

    setSplitTab: (tabId) => cefRpc('setSplitTab', { tabId }),
    openPeek: (url) => cefRpc('openPeek', { url }),
    closePeek: () => cefRpc('closePeek'),
    promotePeekToTab: () => cefRpc('promotePeekToTab'),

    createFolder: (name, color) => cefRpc('createFolder', { name, color }),
    toggleFolderCollapse: (folderId) => cefRpc('toggleFolderCollapse', { folderId }),

    setSidebarCollapsed: (collapsed) => cefRpc('setSidebarCollapsed', { collapsed }),
    setTopBarCollapsed: (collapsed) => cefRpc('setTopBarCollapsed', { collapsed }),
    setOverlayActive: (active) => cefRpc('setOverlayActive', { active }),
    setLayoutInsets: (insets) => cefRpc('setLayoutInsets', insets),

    findInPage: async (options, forward = true) => {
      await cefRpc('findInPage', { options, forward });
      return { activeMatchOrdinal: 0, matches: 0 };
    },
    stopFind: () => cefRpc('stopFind'),

    toggleDevTools: () => cefRpc('toggleDevTools'),
    toggleZapper: () => cefRpc('toggleZapper'),
    setResponsivePreset: (preset, custom) => cefRpc('setResponsivePreset', { preset, custom }),

    setConfigValue: (key, value) => cefRpc('setConfigValue', { key, value }),
    setShortcut: (action, accel) => cefRpc('setShortcut', { action, accel }),
    setBangs: (bangs) => cefRpc('setBangs', { bangs }),

    installUnpackedExtension: async () => undefined,
    toggleExtension: async () => undefined,
    openDownloadFile: (savePath) => cefRpc('openDownloadFile', { savePath }),
    windowControl: (cmd) => cefRpc('windowControl', { cmd }),
  };
}
