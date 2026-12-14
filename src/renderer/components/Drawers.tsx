import React from 'react';
import { FolderOpen, Plus, X } from 'lucide-react';
import type { DownloadItem, ExtensionInfo } from '@shared/types';

export const DownloadsDrawer: React.FC<{
  open: boolean;
  downloads: DownloadItem[];
  onClose: () => void;
  onOpenFile: (path: string) => void;
}> = ({ open, downloads, onClose, onOpenFile }) => {
  if (!open) return null;

  return (
    <div className="drawer-panel no-drag">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Downloads</strong>
        <button className="icon-btn" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {downloads.length === 0 && (
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No downloads yet.</p>
        )}
        {downloads.map((d) => {
          const pct = d.totalBytes > 0 ? Math.round((d.receivedBytes / d.totalBytes) * 100) : 0;
          return (
            <div
              key={d.id}
              style={{
                padding: 10,
                background: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {d.filename}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {d.state === 'progressing' ? `${pct}%` : d.state}
                </div>
              </div>
              {d.state === 'completed' && (
                <button className="icon-btn" onClick={() => onOpenFile(d.savePath)}>
                  <FolderOpen size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ExtensionsDrawer: React.FC<{
  open: boolean;
  extensions: ExtensionInfo[];
  onClose: () => void;
  onInstall: () => void;
  onToggle: (id: string, enabled: boolean) => void;
}> = ({ open, extensions, onClose, onInstall, onToggle }) => {
  if (!open) return null;

  return (
    <div className="drawer-panel no-drag">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Chrome Extensions</strong>
        <button className="icon-btn" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      <button className="icon-btn active" onClick={onInstall} style={{ justifyContent: 'center' }}>
        <Plus size={14} /> Load Unpacked Extension
      </button>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {extensions.length === 0 && (
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            Load any unpacked Chromium extension directory to run it persistently.
          </p>
        )}
        {extensions.map((ext) => (
          <div
            key={ext.id}
            style={{
              padding: 10,
              background: 'var(--bg-card)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 13 }}>{ext.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>v{ext.version}</div>
            </div>
            <button
              className={`icon-btn ${ext.enabled ? 'active' : ''}`}
              onClick={() => onToggle(ext.id, !ext.enabled)}
            >
              {ext.enabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
