import React, { useEffect, useMemo, useState } from 'react';
import { Command, Eye, Globe, Search } from 'lucide-react';
import { resolveCommandInput } from '@shared/configSchema';
import type { SearchShortcut, TabItem } from '@shared/types';

interface CommandBarModalProps {
  open: boolean;
  initialQuery: string;
  tabs: TabItem[];
  bangs: SearchShortcut[];
  defaultEngine: string;
  httpsOnly: boolean;
  onClose: () => void;
  onNavigate: (url: string) => void;
  onPeek: (url: string) => void;
  onSwitchTab: (tabId: string) => void;
}

export const CommandBarModal: React.FC<CommandBarModalProps> = ({
  open,
  initialQuery,
  tabs,
  bangs,
  defaultEngine,
  httpsOnly,
  onClose,
  onNavigate,
  onPeek,
  onSwitchTab,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setSelectedIdx(0);
    }
  }, [open, initialQuery]);

  const resolution = useMemo(
    () => resolveCommandInput(query, tabs, bangs, defaultEngine, httpsOnly),
    [query, tabs, bangs, defaultEngine, httpsOnly],
  );

  const suggestions = useMemo(() => {
    if (resolution.kind === 'tabs') {
      return resolution.matches.map((t) => ({
        id: t.id,
        label: t.title || t.url,
        meta: t.url,
        peekUrl: undefined as string | undefined,
        action: () => onSwitchTab(t.id),
      }));
    }

    if (query.trim().startsWith('@')) {
      const prefix = query.trim().toLowerCase();
      const matchingBangs = [
        { bang: '@Tabs', label: 'Search existing open tabs', meta: '@Tabs <query>' },
        ...bangs.map((b) => ({
          bang: b.bang,
          label: b.label,
          meta: `${b.bang} <search term>`,
        })),
      ].filter((item) => item.bang.toLowerCase().startsWith(prefix));

      if (matchingBangs.length > 0 && !query.includes(' ')) {
        return matchingBangs.map((b) => ({
          id: b.bang,
          label: `${b.bang} — ${b.label}`,
          meta: b.meta,
          peekUrl: undefined as string | undefined,
          action: () => setQuery(`${b.bang} `),
        }));
      }
    }

    if (resolution.kind === 'navigate') {
      return [
        {
          id: 'go',
          label: resolution.label ? `${resolution.label}: ${query}` : resolution.url,
          meta: 'Enter to open • Shift+Enter to Peek',
          peekUrl: resolution.url,
          action: () => onNavigate(resolution.url),
        },
      ];
    }

    return [
      {
        id: 'internal',
        label: `Open ${resolution.rawUrl}`,
        meta: 'Internal Zenith Page',
        peekUrl: undefined as string | undefined,
        action: () => onNavigate(resolution.rawUrl),
      },
    ];
  }, [resolution, query, bangs, onNavigate, onSwitchTab]);

  if (!open) return null;

  const submit = (peekMode = false) => {
    if (peekMode && resolution.kind === 'navigate') {
      onPeek(resolution.url);
      onClose();
      return;
    }
    const picked = suggestions[selectedIdx];
    if (picked) {
      picked.action();
      if (!picked.id.startsWith('@')) onClose();
      return;
    }
    if (resolution.kind === 'navigate') {
      onNavigate(resolution.url);
      onClose();
    } else if (resolution.kind === 'internal') {
      onNavigate(resolution.rawUrl);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop no-drag" onClick={onClose}>
      <div className="command-card" onClick={(e) => e.stopPropagation()}>
        <div className="command-input-wrap">
          <Command size={18} style={{ color: 'var(--accent)' }} />
          <input
            className="command-input"
            value={query}
            autoFocus
            placeholder="URL, search, @YouTube, @Wikipedia, @Tabs, or zenith://config"
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(i + 1, Math.max(0, suggestions.length - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                submit(e.shiftKey);
              }
            }}
          />
        </div>

        <div className="command-results">
          {suggestions.map((item, idx) => (
            <div
              key={item.id}
              className={`command-item ${idx === selectedIdx ? 'selected' : ''}`}
              onClick={() => {
                item.action();
                if (!item.id.startsWith('@')) onClose();
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {resolution.kind === 'tabs' ? <Globe size={14} /> : <Search size={14} />}
                <span>{item.label}</span>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.meta}</span>
                {item.peekUrl && (
                  <button
                    className="icon-btn"
                    style={{ padding: '2px 6px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onPeek(item.peekUrl!);
                      onClose();
                    }}
                    title="Compass Peek Preview"
                  >
                    <Eye size={13} />
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
