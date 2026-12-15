import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Columns2,
  Download,
  FolderPlus,
  Globe,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Puzzle,
  Search,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SpaceItem, TabFolder, TabItem } from '@shared/types';

interface VerticalSidebarProps {
  spaces: SpaceItem[];
  activeSpaceId: string;
  tabs: TabItem[];
  folders: TabFolder[];
  activeTabId: string | null;
  splitTabId: string | null;
  collapsed: boolean;
  expandedWidth: number;
  hoverPreviewEnabled: boolean;
  spaceAccentGlow: boolean;
  onSelectSpace: (spaceId: string) => void;
  onCreateSpace: (name: string, color: string) => void;
  onSelectTab: (tabId: string) => void;
  onSplitTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onTogglePin: (tabId: string) => void;
  onToggleMute: (tabId: string) => void;
  onUnloadTab: (tabId: string) => void;
  onMoveToFolder: (tabId: string, folderId: string | null) => void;
  onCreateFolder: (name: string) => void;
  onToggleFolder: (folderId: string) => void;
  onToggleCollapse: () => void;
  onOpenTabSearch: () => void;
  onOpenDownloads: () => void;
  onOpenExtensions: () => void;
  onOpenConfig: () => void;
  onHibernateAll: () => void;
}

export const VerticalSidebar: React.FC<VerticalSidebarProps> = ({
  spaces,
  activeSpaceId,
  tabs,
  folders,
  activeTabId,
  splitTabId,
  collapsed,
  expandedWidth,
  hoverPreviewEnabled,
  spaceAccentGlow,
  onSelectSpace,
  onCreateSpace,
  onSelectTab,
  onSplitTab,
  onCloseTab,
  onNewTab,
  onTogglePin,
  onToggleMute,
  onUnloadTab,
  onMoveToFolder,
  onCreateFolder,
  onToggleFolder,
  onToggleCollapse,
  onOpenTabSearch,
  onOpenDownloads,
  onOpenExtensions,
  onOpenConfig,
  onHibernateAll,
}) => {
  const [hoveredTab, setHoveredTab] = useState<{ tab: TabItem; top: number } | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [spaceName, setSpaceName] = useState('');

  const activeSpace = spaces.find((s) => s.id === activeSpaceId) ?? spaces[0];
  const spaceTabs = tabs.filter((t) => (t.spaceId || 'space-personal') === activeSpaceId);
  const spaceFolders = folders.filter((f) => (f.spaceId || 'space-personal') === activeSpaceId);

  const pinnedTabs = spaceTabs.filter((t) => t.isPinned);
  const unpinnedTabs = spaceTabs.filter((t) => !t.isPinned);
  const rootTabs = unpinnedTabs.filter((t) => !t.folderId);

  const width = collapsed ? 58 : expandedWidth;

  const renderFavicon = (tab: TabItem) =>
    tab.favicon ? (
      <img
        src={tab.favicon}
        alt=""
        style={{ width: 15, height: 15, borderRadius: 3, flexShrink: 0 }}
      />
    ) : (
      <Globe size={14} style={{ flexShrink: 0, opacity: 0.7 }} />
    );

  const renderTabRow = (tab: TabItem) => {
    const isActive = tab.id === activeTabId;
    const isSplit = tab.id === splitTabId;
    return (
      <div
        key={tab.id}
        className={`tab-row ${isActive ? 'active' : ''} ${tab.isUnloaded ? 'unloaded' : ''}`}
        style={isSplit ? { borderColor: 'rgba(93, 211, 158, 0.55)' } : undefined}
        onClick={() => onSelectTab(tab.id)}
        onMouseEnter={(e) => {
          if (!hoverPreviewEnabled) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHoveredTab({ tab, top: Math.min(rect.top, window.innerHeight - 230) });
        }}
        onMouseLeave={() => setHoveredTab(null)}
        title={tab.title}
      >
        {renderFavicon(tab)}
        {!collapsed && <span className="tab-title">{tab.title || tab.url}</span>}
        {!collapsed && tab.isAudible && (
          <button
            className="icon-btn"
            style={{ padding: 2 }}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute(tab.id);
            }}
            title={tab.isMuted ? 'Unmute tab' : 'Mute tab'}
          >
            {tab.isMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
          </button>
        )}
        {!collapsed && (
          <div className="tab-actions">
            {!isActive && (
              <button
                className={`icon-btn ${isSplit ? 'active' : ''}`}
                style={{ padding: 2 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSplitTab(tab.id);
                }}
                title={isSplit ? 'Close Split View' : 'Open in Split View'}
              >
                <Columns2 size={12} />
              </button>
            )}
            {!tab.isUnloaded && !isActive && (
              <button
                className="icon-btn"
                style={{ padding: 2 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onUnloadTab(tab.id);
                }}
                title="Unload / Hibernate tab"
              >
                <Moon size={12} />
              </button>
            )}
            <button
              className="icon-btn"
              style={{ padding: 2 }}
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(tab.id);
              }}
              title="Pin tab"
            >
              <Pin size={12} />
            </button>
            {spaceFolders.length > 0 && (
              <select
                aria-label="Move to folder"
                value={tab.folderId ?? ''}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => onMoveToFolder(tab.id, e.target.value || null)}
                style={{ width: 18, padding: 0, fontSize: 10 }}
                title="Move tab to folder"
              >
                <option value="">No folder</option>
                {spaceFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
            <button
              className="icon-btn"
              style={{ padding: 2 }}
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tab.id);
              }}
              title="Close tab"
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className="sidebar no-drag"
      style={{
        width,
        borderRightColor:
          spaceAccentGlow && activeSpace ? `${activeSpace.color}55` : undefined,
      }}
    >
      {!collapsed && (
        <div className="space-rail">
          {spaces.map((sp) => (
            <button
              key={sp.id}
              className={`space-pill ${sp.id === activeSpaceId ? 'active' : ''}`}
              style={{ '--space-accent': sp.color } as React.CSSProperties}
              onClick={() => onSelectSpace(sp.id)}
              title={`Space: ${sp.name}`}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 99,
                  background: sp.color,
                }}
              />
              {sp.name}
            </button>
          ))}
          <button
            className="icon-btn"
            style={{ padding: '2px 5px' }}
            onClick={() => setCreatingSpace((v) => !v)}
            title="New Space"
          >
            <Plus size={12} />
          </button>
        </div>
      )}

      {!collapsed && creatingSpace && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (spaceName.trim()) {
              onCreateSpace(spaceName.trim(), '#5dd39e');
              setSpaceName('');
              setCreatingSpace(false);
            }
          }}
          style={{ display: 'flex', gap: 4 }}
        >
          <input
            type="text"
            value={spaceName}
            onChange={(e) => setSpaceName(e.target.value)}
            placeholder="Space name..."
            autoFocus
            style={{ flex: 1, fontSize: 12 }}
          />
          <button className="icon-btn active" type="submit">
            Add
          </button>
        </form>
      )}

      <div className="sidebar-top-actions">
        <button className="icon-btn" onClick={onNewTab} title="New Tab">
          <Plus size={15} />
          {!collapsed && <span>New</span>}
        </button>
        {!collapsed && (
          <div style={{ display: 'flex', gap: 2 }}>
            <button className="icon-btn" onClick={onOpenTabSearch} title="Search Tabs (@Tabs)">
              <Search size={14} />
            </button>
            <button
              className="icon-btn"
              onClick={() => setCreatingFolder((v) => !v)}
              title="New Folder"
            >
              <FolderPlus size={14} />
            </button>
            <button className="icon-btn" onClick={onToggleCollapse} title="Collapse Sidebar">
              <PanelLeftClose size={14} />
            </button>
          </div>
        )}
        {collapsed && (
          <button className="icon-btn" onClick={onToggleCollapse} title="Expand Sidebar">
            <PanelLeftOpen size={14} />
          </button>
        )}
      </div>

      {!collapsed && creatingFolder && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (folderName.trim()) {
              onCreateFolder(folderName.trim());
              setFolderName('');
              setCreatingFolder(false);
            }
          }}
          style={{ display: 'flex', gap: 4 }}
        >
          <input
            type="text"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Folder name..."
            autoFocus
            style={{ flex: 1, fontSize: 12 }}
          />
          <button className="icon-btn active" type="submit">
            Add
          </button>
        </form>
      )}

      {pinnedTabs.length > 0 && (
        <div className="pinned-grid">
          {pinnedTabs.map((tab) => (
            <div
              key={tab.id}
              className={`pinned-tile ${tab.id === activeTabId ? 'active' : ''}`}
              onClick={() => onSelectTab(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                onTogglePin(tab.id);
              }}
              title={`${tab.title} (Right-click to unpin)`}
            >
              {renderFavicon(tab)}
            </div>
          ))}
        </div>
      )}

      <div className="tab-scroll">
        {spaceFolders.map((folder) => {
          const folderTabs = unpinnedTabs.filter((t) => t.folderId === folder.id);
          return (
            <div key={folder.id}>
              {!collapsed && (
                <div className="folder-header" onClick={() => onToggleFolder(folder.id)}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {folder.isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 99,
                        background: folder.color,
                      }}
                    />
                    {folder.name}
                  </span>
                  <span>{folderTabs.length}</span>
                </div>
              )}
              {!folder.isCollapsed && folderTabs.map(renderTabRow)}
            </div>
          );
        })}

        {rootTabs.map(renderTabRow)}
      </div>

      <div className="sidebar-footer">
        <button className="icon-btn" onClick={onOpenDownloads} title="Downloads">
          <Download size={14} />
        </button>
        {!collapsed && (
          <>
            <button className="icon-btn" onClick={onOpenExtensions} title="Extensions">
              <Puzzle size={14} />
            </button>
            <button
              className="icon-btn"
              onClick={onHibernateAll}
              title="Unload all inactive tabs"
            >
              <Moon size={14} />
            </button>
            <button className="icon-btn" onClick={onOpenConfig} title="zenith://config">
              <Settings size={14} />
            </button>
          </>
        )}
      </div>

      {hoveredTab && hoverPreviewEnabled && (
        <div
          className="hover-preview-card"
          style={{ left: width + 10, top: hoveredTab.top }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 2 }}>
            {hoveredTab.tab.title || 'Untitled'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
            {hoveredTab.tab.url}
            {hoveredTab.tab.isUnloaded ? ' • Hibernated' : ''}
          </div>
          {hoveredTab.tab.previewDataUrl && (
            <img src={hoveredTab.tab.previewDataUrl} alt="Tab preview" />
          )}
        </div>
      )}
    </aside>
  );
};
