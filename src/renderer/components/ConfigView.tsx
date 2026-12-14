import React, { useState } from 'react';
import { CONFIG_SCHEMA, resolveCommandInput } from '@shared/configSchema';
import type {
  ConfigMap,
  ConfigValue,
  HotkeyAction,
  SearchShortcut,
  ShortcutMap,
} from '@shared/types';
import { eventToShortcutString } from '../lib/hotkeys';

interface ConfigViewProps {
  config: ConfigMap;
  shortcuts: ShortcutMap;
  bangs: SearchShortcut[];
  onSetConfig: (key: string, value: ConfigValue) => void;
  onSetShortcut: (action: HotkeyAction, accel: string) => void;
  onSetBangs: (bangs: SearchShortcut[]) => void;
  onNavigate: (url: string) => void;
}

export const ConfigView: React.FC<ConfigViewProps> = ({
  config,
  shortcuts,
  bangs,
  onSetConfig,
  onSetShortcut,
  onSetBangs,
  onNavigate,
}) => {
  const [filter, setFilter] = useState('');
  const [recordingAction, setRecordingAction] = useState<HotkeyAction | null>(null);
  const [newBang, setNewBang] = useState('');
  const [newBangUrl, setNewBangUrl] = useState('');

  const filteredSchema = CONFIG_SCHEMA.filter(
    (entry) =>
      entry.key.toLowerCase().includes(filter.toLowerCase()) ||
      entry.description.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="internal-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>zenith://config</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: 13 }}>
            Live browser preferences, customizable hotkeys, and @ shortcut bangs.
          </p>
        </div>
        <button
          className="icon-btn active"
          onClick={() => {
            const target = resolveCommandInput(
              'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
              [],
              bangs,
              String(config['browser.search.defaultEngine']),
            );
            if (target.kind === 'navigate') onNavigate(target.url);
          }}
        >
          Test Obsidian PDF Viewer
        </button>
      </div>

      <input
        type="text"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Search preference name (e.g. adblock, transparent, pdf, touch)..."
        style={{ width: '100%', marginTop: 18, padding: '10px 12px' }}
      />

      <table className="config-table">
        <thead>
          <tr>
            <th>Preference</th>
            <th>Value</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          {filteredSchema.map((entry) => {
            const current = config[entry.key] ?? entry.defaultValue;
            return (
              <tr key={entry.key}>
                <td style={{ fontFamily: 'monospace', fontSize: 12.5 }}>{entry.key}</td>
                <td>
                  {entry.type === 'boolean' ? (
                    <button
                      className={`icon-btn ${current ? 'active' : ''}`}
                      onClick={() => onSetConfig(entry.key, !current)}
                    >
                      {String(current)}
                    </button>
                  ) : entry.type === 'select' ? (
                    <select
                      value={String(current)}
                      onChange={(e) => onSetConfig(entry.key, e.target.value)}
                    >
                      {entry.options?.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : entry.type === 'number' ? (
                    <input
                      type="number"
                      value={Number(current)}
                      onChange={(e) => onSetConfig(entry.key, Number(e.target.value))}
                      style={{ width: 90 }}
                    />
                  ) : (
                    <input
                      type="text"
                      value={String(current)}
                      onChange={(e) => onSetConfig(entry.key, e.target.value)}
                      style={{ width: 260 }}
                    />
                  )}
                </td>
                <td style={{ color: 'var(--text-muted)' }}>{entry.description}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2 style={{ marginTop: 32, fontSize: 18 }}>Customizable Hotkeys</h2>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: 10,
          marginTop: 12,
        }}
      >
        {(Object.entries(shortcuts) as [HotkeyAction, string][]).map(([action, accel]) => (
          <div
            key={action}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 12px',
              background: 'var(--bg-card)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <span style={{ fontSize: 13 }}>{action}</span>
            <button
              className={`icon-btn ${recordingAction === action ? 'active' : ''}`}
              onClick={() => setRecordingAction(action)}
              onKeyDown={(e) => {
                if (recordingAction !== action) return;
                e.preventDefault();
                if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
                onSetShortcut(action, eventToShortcutString(e));
                setRecordingAction(null);
              }}
            >
              {recordingAction === action ? 'Press keys...' : accel}
            </button>
          </div>
        ))}
      </div>

      <h2 style={{ marginTop: 32, fontSize: 18 }}>@ Search Shortcuts</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
        {bangs.map((b, i) => (
          <div
            key={b.bang}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px',
              background: 'var(--bg-card)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <span>
              <strong>{b.bang}</strong>{' '}
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>({b.urlTemplate})</span>
            </span>
            <button
              className="icon-btn"
              onClick={() => onSetBangs(bangs.filter((_, idx) => idx !== i))}
            >
              Remove
            </button>
          </div>
        ))}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newBang.trim() || !newBangUrl.includes('%s')) return;
            const bang = newBang.startsWith('@') ? newBang.trim() : `@${newBang.trim()}`;
            onSetBangs([
              ...bangs,
              {
                bang,
                aliases: [bang.toLowerCase()],
                label: `Search ${bang.slice(1)}`,
                urlTemplate: newBangUrl.trim(),
              },
            ]);
            setNewBang('');
            setNewBangUrl('');
          }}
          style={{ display: 'flex', gap: 8, marginTop: 6 }}
        >
          <input
            type="text"
            placeholder="@Reddit"
            value={newBang}
            onChange={(e) => setNewBang(e.target.value)}
            style={{ width: 140 }}
          />
          <input
            type="text"
            placeholder="https://www.reddit.com/search/?q=%s"
            value={newBangUrl}
            onChange={(e) => setNewBangUrl(e.target.value)}
            style={{ flex: 1 }}
          />
          <button className="icon-btn active" type="submit">
            Add Bang
          </button>
        </form>
      </div>
    </div>
  );
};
