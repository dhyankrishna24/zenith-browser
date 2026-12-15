import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Code2,
  Columns2,
  Cpu,
  EyeOff,
  Minus,
  Monitor,
  RotateCw,
  Shield,
  ShieldOff,
  Smartphone,
  Square,
  Tablet,
  Wand2,
  X,
} from 'lucide-react';
import type { PerfMetrics, ResponsivePreset, TabItem } from '@shared/types';

interface TopBarProps {
  activeTab: TabItem | undefined;
  collapsed: boolean;
  adblockEnabled: boolean;
  zapperActive: boolean;
  splitActive: boolean;
  responsivePreset: ResponsivePreset;
  perf: PerfMetrics;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onFocusCommandBar: () => void;
  onToggleAdblock: () => void;
  onToggleZapper: () => void;
  onClearSplit: () => void;
  onToggleDevTools: () => void;
  onToggleTopBar: () => void;
  onCycleResponsive: () => void;
  onWindowControl: (cmd: 'minimize' | 'maximize' | 'close') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  collapsed,
  adblockEnabled,
  zapperActive,
  splitActive,
  responsivePreset,
  perf,
  onBack,
  onForward,
  onReload,
  onFocusCommandBar,
  onToggleAdblock,
  onToggleZapper,
  onClearSplit,
  onToggleDevTools,
  onToggleTopBar,
  onCycleResponsive,
  onWindowControl,
}) => {
  const ResponsiveIcon =
    responsivePreset === 'mobile'
      ? Smartphone
      : responsivePreset === 'tablet'
        ? Tablet
        : Monitor;

  return (
    <header className={`topbar drag-region ${collapsed ? 'collapsed' : ''}`}>
      <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <button
          className="icon-btn"
          disabled={!activeTab?.canGoBack}
          onClick={onBack}
          title="Back"
        >
          <ArrowLeft size={14} />
        </button>
        <button
          className="icon-btn"
          disabled={!activeTab?.canGoForward}
          onClick={onForward}
          title="Forward"
        >
          <ArrowRight size={14} />
        </button>
        <button className="icon-btn" onClick={onReload} title="Reload">
          <RotateCw size={14} className={activeTab?.isLoading ? 'spin' : ''} />
        </button>
      </div>

      <div className="url-pill no-drag" onClick={onFocusCommandBar}>
        <span className="url-pill-text">
          {activeTab?.url || 'Search or type @YouTube, @Wikipedia, @Tabs...'}
        </span>
        <button
          className="shield-badge"
          onClick={(e) => {
            e.stopPropagation();
            onToggleAdblock();
          }}
          title={`Brave adblock (${perf.adblockEngine}) — click to toggle`}
        >
          {adblockEnabled ? <Shield size={12} /> : <ShieldOff size={12} />}
          <span>{adblockEnabled ? `${perf.blockedCount} blocked` : 'Off'}</span>
        </button>
      </div>

      <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span className="perf-pill" title="Browser memory & loaded tabs">
          <Cpu size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          {perf.totalMemoryMb}MB • {perf.loadedTabs} live
        </span>
        {splitActive && (
          <button
            className="icon-btn active"
            onClick={onClearSplit}
            title="Exit Split View"
          >
            <Columns2 size={14} />
          </button>
        )}
        <button
          className={`icon-btn ${responsivePreset !== 'desktop' ? 'active' : ''}`}
          onClick={onCycleResponsive}
          title={`Viewport: ${responsivePreset} (click to cycle)`}
        >
          <ResponsiveIcon size={14} />
        </button>
        <button
          className={`icon-btn ${zapperActive ? 'active' : ''}`}
          onClick={onToggleZapper}
          title="Element Zapper (click page elements to hide)"
        >
          <Wand2 size={14} />
        </button>
        <button className="icon-btn" onClick={onToggleDevTools} title="Toggle DevTools (F12)">
          <Code2 size={14} />
        </button>
        <button
          className="icon-btn"
          onClick={onToggleTopBar}
          title="Collapse top bar for full vertical space"
        >
          <EyeOff size={14} />
        </button>
        <button
          className="icon-btn"
          onClick={() => onWindowControl('minimize')}
          title="Minimize"
        >
          <Minus size={13} />
        </button>
        <button
          className="icon-btn"
          onClick={() => onWindowControl('maximize')}
          title="Maximize"
        >
          <Square size={12} />
        </button>
        <button
          className="icon-btn"
          onClick={() => onWindowControl('close')}
          title="Close"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
};
