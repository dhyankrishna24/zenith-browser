import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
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
import type { TabFolder, TabItem } from '@shared/types';

interface VerticalSidebarProps {
  tabs: TabItem[];
  folders: TabFolder[];
  activeTabId: string | null;
  collapsed: boolean;
  expandedWidth: number;
  hoverPreviewEnabled: boolean;
  onSelectTab: (tabId: string) => void;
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
  tabs,
  folders,
  activeTabId,
  collapsed,
  expandedWidth,
  hoverPreviewEnabled,
  onSelectTab,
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

  const pinnedTabs = tabs.filter((t) => t.isPinned);
  const unpinnedTabs = tabs.filter((t) => !t.isPinned);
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
    return (
      <div
        key={tab.id}
        className={`tab-row ${isActive ? 'active' : ''} ${tab.isUnloaded ? 'unloaded' : ''}`}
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
            {folders.length > 0 && (
              <select
                aria-label="Move to folder"
                value={tab.folderId ?? ''}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => onMoveToFolder(tab.id, e.target.value || null)}
                style={{ width: 18, padding: 0, fontSize: 10 }}
                title="Move tab to folder"
              >
                <option value="">No folder</option>
                {folders.map((f) => (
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
    <aside className="sidebar no-drag" style={{ width }}>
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
        {folders.map((folder) => {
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
