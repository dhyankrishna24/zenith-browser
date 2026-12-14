import React, { useState } from 'react';
import { Search, Shield, Sparkles } from 'lucide-react';
import { resolveCommandInput } from '@shared/configSchema';
import type { SearchShortcut, TabItem } from '@shared/types';

interface NewTabViewProps {
  tabs: TabItem[];
  bangs: SearchShortcut[];
  defaultEngine: string;
  httpsOnly: boolean;
  blockedCount: number;
  onNavigate: (url: string) => void;
  onSwitchToFloatingMode: () => void;
}

export const NewTabView: React.FC<NewTabViewProps> = ({
  tabs,
  bangs,
  defaultEngine,
  httpsOnly,
  blockedCount,
  onNavigate,
  onSwitchToFloatingMode,
}) => {
  const [query, setQuery] = useState('');

  return (
    <div
      className="internal-page"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 22,
      }}
    >
      <div style={{ textAlign: 'center' }}>
        <h1 style={{ fontSize: 38, margin: 0, letterSpacing: '-0.03em' }}>Zenith</h1>
        <p style={{ color: 'var(--text-muted)', marginTop: 6, fontSize: 13 }}>
          Chromium speed • Brave adblock-rust ({blockedCount} blocked) • Zen glass workspace
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const res = resolveCommandInput(query, tabs, bangs, defaultEngine, httpsOnly);
          if (res.kind === 'navigate') onNavigate(res.url);
          else if (res.kind === 'internal') onNavigate(res.rawUrl);
        }}
        style={{
          width: 'min(620px, 90%)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 999,
          padding: '11px 18px',
        }}
      >
        <Search size={18} style={{ color: 'var(--accent)' }} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search or try @YouTube, @Wikipedia, @Tabs..."
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            fontSize: 15,
          }}
          autoFocus
        />
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {bangs.map((b) => (
          <button
            key={b.bang}
            className="icon-btn"
            style={{ background: 'var(--bg-card)', padding: '6px 12px' }}
            onClick={() => setQuery(`${b.bang} `)}
          >
            {b.bang}
          </button>
        ))}
        <button
          className="icon-btn"
          style={{ background: 'var(--bg-card)', padding: '6px 12px' }}
          onClick={onSwitchToFloatingMode}
        >
          <Sparkles size={13} />
          Switch to Floating Address Bar Mode
        </button>
        <button
          className="icon-btn"
          style={{ background: 'var(--bg-card)', padding: '6px 12px' }}
          onClick={() => onNavigate('https://open.spotify.com')}
        >
          <Shield size={13} />
          Open Spotify (Ad-Shielded)
        </button>
      </div>
    </div>
  );
};
