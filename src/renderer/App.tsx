import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type {
  BrowserStateSnapshot,
  FindOptions,
  FindStatus,
  ResponsivePreset,
} from '@shared/types';
import { CommandBarModal } from './components/CommandBarModal';
import { ConfigView } from './components/ConfigView';
import { DownloadsDrawer, ExtensionsDrawer } from './components/Drawers';
import { FindBar } from './components/FindBar';
import { NewTabView } from './components/NewTabView';
import { TopBar } from './components/TopBar';
import { VerticalSidebar } from './components/VerticalSidebar';
import { matchHotkeyAction } from './lib/hotkeys';

const RESPONSIVE_ORDER: ResponsivePreset[] = ['desktop', 'tablet', 'mobile'];

export const App: React.FC = () => {
  const [state, setState] = useState<BrowserStateSnapshot | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandSeed, setCommandSeed] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [findStatus, setFindStatus] = useState<FindStatus>({ activeMatchOrdinal: 0, matches: 0 });
  const [drawer, setDrawer] = useState<'none' | 'downloads' | 'extensions'>('none');

  useEffect(() => {
    void window.zenith.getState().then(setState);
    const unsubState = window.zenith.onState(setState);
    const unsubFind = window.zenith.onFindStatus(setFindStatus);
    return () => {
      unsubState();
      unsubFind();
    };
  }, []);

  // Sync overlay visibility so native CEF views never cover floating modals
  useEffect(() => {
    const anyOverlay = commandOpen || drawer !== 'none';
    void window.zenith.setOverlayActive(anyOverlay);
  }, [commandOpen, drawer]);

  // Sync layout insets for sidebar & topbar
  useEffect(() => {
    if (!state) return;
    const sidebarWidth = state.sidebarCollapsed
      ? 58
      : Number(state.config['browser.ui.sidebarWidth'] ?? 256);
    const topBarHeight = state.topBarCollapsed ? 6 : 46;
    void window.zenith.setLayoutInsets({ sidebarWidth, topBarHeight });
  }, [state?.sidebarCollapsed, state?.topBarCollapsed, state?.config]);

  const openNewTab = useCallback(() => {
    if (!state) return;
    if (state.config['browser.newtab.mode'] === 'floating') {
      setCommandSeed('');
      setCommandOpen(true);
    } else {
      void window.zenith.createTab('zenith://newtab');
    }
  }, [state]);

  // Global custom hotkey listener
  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const action = matchHotkeyAction(e, state.shortcuts);
      if (!action) return;
      e.preventDefault();
      switch (action) {
        case 'newTab':
          openNewTab();
          break;
        case 'toggleCommandBar':
          setCommandSeed('');
          setCommandOpen((v) => !v);
          break;
        case 'focusUrl': {
          const cur = state.tabs.find((t) => t.id === state.activeTabId);
          setCommandSeed(cur?.url && !cur.url.startsWith('zenith://') ? cur.url : '');
          setCommandOpen(true);
          break;
        }
        case 'tabSearch':
          setCommandSeed('@Tabs ');
          setCommandOpen(true);
          break;
        case 'closeTab':
          if (state.peekUrl) {
            void window.zenith.closePeek();
          } else if (state.activeTabId) {
            void window.zenith.closeTab(state.activeTabId);
          }
          break;
        case 'reopenTab':
          void window.zenith.reopenClosedTab();
          break;
        case 'toggleSidebar':
          void window.zenith.setSidebarCollapsed(!state.sidebarCollapsed);
          break;
        case 'toggleTopBar':
          void window.zenith.setTopBarCollapsed(!state.topBarCollapsed);
          break;
        case 'findInPage':
          setFindOpen((v) => !v);
          break;
        case 'toggleZapper':
          void window.zenith.toggleZapper();
          break;
        case 'toggleDevTools':
          void window.zenith.toggleDevTools();
          break;
        case 'unloadTab':
          if (state.activeTabId) void window.zenith.unloadTab(state.activeTabId);
          break;
        case 'openDownloads':
          setDrawer((d) => (d === 'downloads' ? 'none' : 'downloads'));
          break;
        case 'openConfig':
          void window.zenith.createTab('zenith://config');
          break;
        case 'reloadTab':
          void window.zenith.reload();
          break;
        case 'toggleSplitView': {
          if (state.splitTabId) {
            void window.zenith.setSplitTab('');
          } else {
            const candidate = state.tabs.find(
              (t) => t.spaceId === state.activeSpaceId && t.id !== state.activeTabId,
            );
            if (candidate) void window.zenith.setSplitTab(candidate.id);
          }
          break;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, openNewTab]);

  const handleFind = useCallback((opts: FindOptions, forward: boolean) => {
    void window.zenith.findInPage(opts, forward);
  }, []);

  if (!state) return null;

  const activeTab = state.tabs.find((t) => t.id === state.activeTabId);
  const transparent = Boolean(state.config['browser.ui.transparentBorders']);
  const touchMode = Boolean(state.config['browser.touch.enhancedTargets']);
  const expandedWidth = Number(state.config['browser.ui.sidebarWidth'] ?? 256);

  return (
    <div className={`zenith-shell ${transparent ? '' : 'opaque'} ${touchMode ? 'touch-mode' : ''}`}>
      <TopBar
        activeTab={activeTab}
        collapsed={state.topBarCollapsed}
        adblockEnabled={Boolean(state.config['browser.adblock.enabled'])}
        zapperActive={state.zapperActive}
        splitActive={Boolean(state.splitTabId)}
        responsivePreset={state.responsivePreset}
        perf={state.perf}
        onBack={() => void window.zenith.goBack()}
        onForward={() => void window.zenith.goForward()}
        onReload={() => void window.zenith.reload()}
        onFocusCommandBar={() => {
          setCommandSeed(activeTab?.url && !activeTab.url.startsWith('zenith://') ? activeTab.url : '');
          setCommandOpen(true);
        }}
        onToggleAdblock={() =>
          void window.zenith.setConfigValue(
            'browser.adblock.enabled',
            !Boolean(state.config['browser.adblock.enabled']),
          )
        }
        onToggleZapper={() => void window.zenith.toggleZapper()}
        onClearSplit={() => void window.zenith.setSplitTab('')}
        onToggleDevTools={() => void window.zenith.toggleDevTools()}
        onToggleTopBar={() => void window.zenith.setTopBarCollapsed(!state.topBarCollapsed)}
        onCycleResponsive={() => {
          const next =
            RESPONSIVE_ORDER[
              (RESPONSIVE_ORDER.indexOf(state.responsivePreset) + 1) % RESPONSIVE_ORDER.length
            ];
          void window.zenith.setResponsivePreset(next);
        }}
        onWindowControl={(cmd) => void window.zenith.windowControl(cmd)}
      />

      <div className="workspace">
        <VerticalSidebar
          spaces={state.spaces}
          activeSpaceId={state.activeSpaceId}
          tabs={state.tabs}
          folders={state.folders}
          activeTabId={state.activeTabId}
          splitTabId={state.splitTabId}
          collapsed={state.sidebarCollapsed}
          expandedWidth={expandedWidth}
          hoverPreviewEnabled={Boolean(state.config['browser.tabs.hoverPreview'])}
          spaceAccentGlow={Boolean(state.config['browser.ui.spaceAccentGlow'])}
          onSelectSpace={(id) => void window.zenith.switchSpace(id)}
          onCreateSpace={(name, color) => void window.zenith.createSpace(name, color)}
          onSelectTab={(id) => void window.zenith.switchTab(id)}
          onSplitTab={(id) => void window.zenith.setSplitTab(id)}
          onCloseTab={(id) => void window.zenith.closeTab(id)}
          onNewTab={openNewTab}
          onTogglePin={(id) => void window.zenith.togglePinTab(id)}
          onToggleMute={(id) => void window.zenith.toggleMuteTab(id)}
          onUnloadTab={(id) => void window.zenith.unloadTab(id)}
          onMoveToFolder={(id, fId) => void window.zenith.moveTabToFolder(id, fId)}
          onCreateFolder={(name) => void window.zenith.createFolder(name, '#8f7ef7')}
          onToggleFolder={(fId) => void window.zenith.toggleFolderCollapse(fId)}
          onToggleCollapse={() => void window.zenith.setSidebarCollapsed(!state.sidebarCollapsed)}
          onOpenTabSearch={() => {
            setCommandSeed('@Tabs ');
            setCommandOpen(true);
          }}
          onOpenDownloads={() => setDrawer((d) => (d === 'downloads' ? 'none' : 'downloads'))}
          onOpenExtensions={() => setDrawer((d) => (d === 'extensions' ? 'none' : 'extensions'))}
          onOpenConfig={() => void window.zenith.createTab('zenith://config')}
          onHibernateAll={() => void window.zenith.hibernateInactiveTabs()}
        />

        <main className="content-stage">
          {activeTab?.url === 'zenith://config' && (
            <ConfigView
              config={state.config}
              shortcuts={state.shortcuts}
              bangs={state.bangs}
              onSetConfig={(k, v) => void window.zenith.setConfigValue(k, v)}
              onSetShortcut={(a, k) => void window.zenith.setShortcut(a, k)}
              onSetBangs={(b) => void window.zenith.setBangs(b)}
              onNavigate={(url) => void window.zenith.navigate(url)}
            />
          )}

          {(!activeTab || activeTab.url === 'zenith://newtab') && (
            <NewTabView
              tabs={state.tabs}
              bangs={state.bangs}
              defaultEngine={String(state.config['browser.search.defaultEngine'])}
              httpsOnly={Boolean(state.config['browser.security.httpsOnly'])}
              blockedCount={state.perf.blockedCount}
              onNavigate={(url) => void window.zenith.navigate(url)}
              onSwitchToFloatingMode={() => {
                void window.zenith.setConfigValue('browser.newtab.mode', 'floating');
                setCommandSeed('');
                setCommandOpen(true);
              }}
            />
          )}
        </main>
      </div>

      {state.peekUrl && (
        <div className="peek-header no-drag">
          <span style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Peek: {state.peekUrl}
          </span>
          <button
            className="icon-btn active"
            onClick={() => void window.zenith.promotePeekToTab()}
          >
            <ExternalLink size={13} /> Open as Tab
          </button>
          <button
            className="icon-btn"
            onClick={() => void window.zenith.closePeek()}
          >
            <X size={13} /> Close
          </button>
        </div>
      )}

      <CommandBarModal
        open={commandOpen}
        initialQuery={commandSeed}
        tabs={state.tabs}
        bangs={state.bangs}
        defaultEngine={String(state.config['browser.search.defaultEngine'])}
        httpsOnly={Boolean(state.config['browser.security.httpsOnly'])}
        onClose={() => setCommandOpen(false)}
        onNavigate={(url) => {
          if (state.config['browser.newtab.mode'] === 'floating' && commandSeed === '') {
            void window.zenith.createTab(url);
          } else {
            void window.zenith.navigate(url);
          }
        }}
        onPeek={(url) => void window.zenith.openPeek(url)}
        onSwitchTab={(tabId) => void window.zenith.switchTab(tabId)}
      />

      <FindBar
        open={findOpen}
        status={findStatus}
        onFind={handleFind}
        onClose={() => {
          setFindOpen(false);
          void window.zenith.stopFind();
        }}
      />

      <DownloadsDrawer
        open={drawer === 'downloads'}
        downloads={state.downloads}
        onClose={() => setDrawer('none')}
        onOpenFile={(p) => void window.zenith.openDownloadFile(p)}
      />

      <ExtensionsDrawer
        open={drawer === 'extensions'}
        extensions={state.extensions}
        onClose={() => setDrawer('none')}
        onInstall={() => void window.zenith.installUnpackedExtension()}
        onToggle={(id, en) => void window.zenith.toggleExtension(id, en)}
      />
    </div>
  );
};
