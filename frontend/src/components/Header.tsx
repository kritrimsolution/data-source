import React, { useState, useRef, useEffect } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  StepForward, 
  Download, 
  Sun, 
  Moon, 
  TrendingUp, 
  Cpu, 
  ShoppingCart, 
  Activity, 
  CloudRain, 
  Share2, 
  ShieldAlert, 
  HeartPulse,
  Zap,
  Clock,
  Layers,
  ChevronDown,
  Check,
  Keyboard,
  Globe,
  Copy,
  ShoppingBag,
  Package,
  CreditCard,
  Send
} from 'lucide-react';
import type { StreamModeId, StreamStats, ThemeMode, ViewTab } from '../types';
import { streamService, MODES_CONFIG, getExternalStreamUrl } from '../services/streamService';

interface HeaderProps {
  stats: StreamStats;
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  onSelectMode: (mode: StreamModeId) => void;
  onSelectModes: (modes: StreamModeId[]) => void;
  onResetBuffer: () => void;
  onExport: (format: 'json' | 'csv' | 'ndjson') => void;
  onOpenExternalModal: () => void;
  onOpenShortcuts: () => void;
  showUrlBar?: boolean;
  onToggleUrlBar?: () => void;
  outboundRunning?: boolean;
}

const ICON_MAP: Record<string, React.ReactNode> = {
  TrendingUp: <TrendingUp size={14} />,
  Cpu: <Cpu size={14} />,
  ShoppingCart: <ShoppingCart size={14} />,
  ShoppingBag: <ShoppingBag size={14} />,
  Package: <Package size={14} />,
  CreditCard: <CreditCard size={14} />,
  Activity: <Activity size={14} />,
  CloudRain: <CloudRain size={14} />,
  Share2: <Share2 size={14} />,
  ShieldAlert: <ShieldAlert size={14} />,
  HeartPulse: <HeartPulse size={14} />,
};

export const Header: React.FC<HeaderProps> = ({
  stats,
  theme,
  onToggleTheme,
  activeTab,
  onSelectTab,
  onSelectMode,
  onSelectModes,
  onResetBuffer,
  onExport,
  onOpenExternalModal,
  onOpenShortcuts,
  showUrlBar,
  onToggleUrlBar,
  outboundRunning = false
}) => {
  const [isSourceMenuOpen, setIsSourceMenuOpen] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [connectCopied, setConnectCopied] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const activeModes = stats.modes && stats.modes.length > 0 ? stats.modes : [stats.mode];
  const isMulti = activeModes.length > 1;
  const externalFeedUrl = getExternalStreamUrl(activeModes, 'sse', stats.interval);

  const intervals = [
    { label: '50ms', value: 0.05 },
    { label: '250ms', value: 0.25 },
    { label: '500ms', value: 0.5 },
    { label: '1.0s', value: 1.0 },
    { label: '2.0s', value: 2.0 },
  ];

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsSourceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentModeInfo = isMulti
    ? {
        id: stats.mode,
        name: `${activeModes.length} SOURCES ACTIVE`,
        description: activeModes.join(', '),
        category: 'Multi-Stream',
        icon: 'Layers',
        keyMetrics: [],
        anomalyTypes: []
      }
    : MODES_CONFIG.find(m => m.id === activeModes[0]) || {
        id: stats.mode,
        name: stats.mode.toUpperCase(),
        description: stats.url,
        category: 'Universal Stream',
        icon: 'Activity',
        keyMetrics: [],
        anomalyTypes: []
      };

  const toggleMultiMode = (e: React.MouseEvent, modeId: StreamModeId) => {
    e.stopPropagation();
    const exists = activeModes.includes(modeId);
    const next = exists
      ? (activeModes.length > 1 ? activeModes.filter(m => m !== modeId) : activeModes)
      : [...activeModes, modeId];
    onSelectModes(next);
  };

  const handleCopyExternalFeed = () => {
    navigator.clipboard.writeText(externalFeedUrl);
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 1800);
  };

  const handleConnectClick = () => {
    navigator.clipboard.writeText(externalFeedUrl);
    setConnectCopied(true);
    setTimeout(() => setConnectCopied(false), 2200);
    onOpenExternalModal();
  };


  return (
    <header style={{
      backgroundColor: 'var(--bg-surface)',
      borderBottom: '1px solid var(--border-subtle)',
      position: 'sticky',
      top: 0,
      zIndex: 60,
      backdropFilter: 'blur(10px)',
      boxShadow: 'var(--shadow-sm)'
    }}>
      {/* Tier 1: Main Brand, Streaming Master Controls & Telemetry Chips */}
      <div style={{
        maxWidth: 1720,
        margin: '0 auto',
        padding: '0.65rem 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
      }}>
        {/* Brand & Connection State */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{
              width: 30,
              height: 30,
              backgroundColor: 'var(--accent-solid)',
              color: 'var(--accent-inverted)',
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '0.85rem',
              letterSpacing: '-0.05em'
            }}>
              DS
            </div>
            <div>
              <div style={{ 
                fontSize: '0.875rem', 
                fontWeight: 800, 
                letterSpacing: '0.04em', 
                textTransform: 'uppercase',
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.45rem' 
              }}>
                DATA_SOURCE
                <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>//</span>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>TELEMETRY HUB</span>
              </div>
            </div>
          </div>

          {/* Status Badge */}
          <div className={`bw-badge ${stats.isPaused ? 'bw-badge-outline' : 'bw-badge-live'}`}>
            {stats.isPaused ? (
              <span style={{ width: 7, height: 7, backgroundColor: 'var(--text-muted)', borderRadius: '50%', display: 'inline-block' }} />
            ) : (
              <span className="live-dot" />
            )}
            <span style={{ fontWeight: 700 }}>{stats.isPaused ? 'STANDBY' : 'STREAMING'}</span>
            <span style={{ color: 'var(--text-muted)' }}>|</span>
            <span className="mono">{stats.totalRecords.toLocaleString()} REC</span>
          </div>

          <div className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.675rem' }}>
            {stats.backendOnline ? 'PYTHON BACKEND' : 'BROWSER SIM'}
          </div>
        </div>

        {/* Master Playback & Speed Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Primary Start / Stop Button */}
          <button 
            className={`bw-btn ${stats.isPaused ? 'bw-btn-solid' : ''}`}
            onClick={() => stats.isPaused ? streamService.start() : streamService.stop()}
            title={stats.isPaused ? 'Start Live Ingestion (Space)' : 'Pause Live Stream (Space)'}
            style={{ 
              padding: '0.4rem 0.95rem', 
              fontSize: '0.8rem', 
              fontWeight: 700,
              minWidth: 125
            }}
          >
            {stats.isPaused ? <Play size={13} fill="currentColor" /> : <Pause size={13} fill="currentColor" />}
            <span>{stats.isPaused ? 'START STREAM' : 'PAUSE'}</span>
          </button>

          {/* Step 1 record */}
          <button 
            className="bw-btn bw-btn-icon"
            onClick={() => streamService.step()}
            title="Step 1 Ingestion Tick"
          >
            <StepForward size={14} />
          </button>

          {/* Reset buffer */}
          <button 
            className="bw-btn bw-btn-icon"
            onClick={onResetBuffer}
            title="Reset In-Memory Buffer & Telemetry Counters"
          >
            <RotateCcw size={14} />
          </button>

          {/* Speed Interval Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginLeft: '0.25rem' }}>
            <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)', fontWeight: 600 }}>SPEED:</span>
            <div className="tab-group">
              {intervals.map(i => (
                <button
                  key={i.label}
                  className={`tab-btn ${Math.abs(stats.interval - i.value) < 0.01 ? 'active' : ''}`}
                  style={{ padding: '0.2rem 0.45rem', fontSize: '0.675rem' }}
                  onClick={() => streamService.setInterval(i.value)}
                >
                  {i.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Telemetry Chips & System Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Telemetry Chips */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <div className="telemetry-chip" title="Real-time Ingestion Throughput">
              <Zap size={11} style={{ color: 'var(--text-secondary)' }} />
              <span className="mono" style={{ fontWeight: 700 }}>{stats.recordsPerSec.toFixed(1)}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>rps</span>
            </div>

            <div className={`telemetry-chip ${stats.anomaliesDetected > 0 ? 'bw-badge-danger' : ''}`} title="Anomalies Ingested">
              <ShieldAlert size={11} style={{ color: stats.anomaliesDetected > 0 ? 'var(--danger-text)' : 'var(--text-muted)' }} />
              <span className="mono" style={{ fontWeight: 700 }}>{stats.anomaliesDetected}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>anom</span>
            </div>

            <div className="telemetry-chip" title="Ingestion Latency">
              <Clock size={11} style={{ color: 'var(--text-secondary)' }} />
              <span className="mono" style={{ fontWeight: 700 }}>{stats.latencyMs}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>ms</span>
            </div>

            <div className="telemetry-chip" title="In-Memory Buffer Retention">
              <Layers size={11} style={{ color: 'var(--text-secondary)' }} />
              <span className="mono" style={{ fontWeight: 700 }}>{stats.bufferSize}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>/500</span>
            </div>
          </div>

          <div style={{ width: 1, height: 18, backgroundColor: 'var(--border-subtle)', margin: '0 0.2rem' }} />

          {/* Export Dropdown Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <button 
              className="bw-btn bw-btn-sm"
              onClick={() => onExport('csv')}
              title="Download CSV Snapshot"
              style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
            >
              <Download size={11} />
              <span>CSV</span>
            </button>
            <button 
              className="bw-btn bw-btn-sm"
              onClick={() => onExport('json')}
              title="Download JSON Snapshot"
              style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
            >
              <Download size={11} />
              <span>JSON</span>
            </button>
          </div>

          {/* Connect to Website (Copies Link + Opens Modal) */}
          <button
            className={`bw-btn bw-btn-sm ${connectCopied ? 'bw-btn-solid' : 'bw-btn-solid'}`}
            onClick={handleConnectClick}
            title="Click to copy live data stream link for other websites & open guide"
            style={{ 
              fontSize: '0.725rem', 
              padding: '0.25rem 0.75rem', 
              gap: '0.35rem',
              fontWeight: 700
            }}
          >
            {connectCopied ? <Check size={12} /> : <Share2 size={12} />}
            <span>{connectCopied ? 'LINK COPIED!' : 'CONNECT'}</span>
          </button>

          {/* Shortcuts Guide Button */}
          <button
            className="bw-btn bw-btn-icon"
            onClick={onOpenShortcuts}
            title="Keyboard Shortcuts (?)"
            style={{ padding: '0.35rem' }}
          >
            <Keyboard size={13} />
          </button>

          {/* Theme Toggle */}
          <button 
            className="bw-btn bw-btn-icon"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            style={{ padding: '0.35rem' }}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          </button>
        </div>
      </div>

      {/* Tier 2: Stream Source Switcher Ribbon & View Navigation Tabs */}
      <div style={{
        maxWidth: 1720,
        margin: '0 auto',
        padding: '0.4rem 1.5rem',
        borderTop: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
      }}>
        {/* Left: Stream Source Switcher Dropdown & URI Pill */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Active Source Dropdown Trigger */}
          <div style={{ position: 'relative' }} ref={dropdownRef}>
            <button
              className="bw-btn"
              onClick={() => setIsSourceMenuOpen(!isSourceMenuOpen)}
              style={{
                padding: '0.3rem 0.75rem',
                fontSize: '0.775rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                borderRadius: 6,
                backgroundColor: isSourceMenuOpen ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                borderColor: isSourceMenuOpen ? 'var(--border-strong)' : 'var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.675rem', textTransform: 'uppercase' }}>SOURCE:</span>
                {currentModeInfo.icon === 'Layers' ? <Layers size={14} /> : (ICON_MAP[currentModeInfo.icon] || <Activity size={13} />)}
                <span>{currentModeInfo.name}</span>
                <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem', padding: '0.1rem 0.35rem' }}>
                  {currentModeInfo.category}
                </span>
              </div>
              <ChevronDown size={12} style={{ transform: isSourceMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
            </button>

            {/* Floating Source Selector Popover */}
            {isSourceMenuOpen && (
              <div style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                marginTop: 6,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-muted)',
                borderRadius: 8,
                boxShadow: 'var(--shadow-lg)',
                zIndex: 80,
                width: 360,
                maxHeight: 460,
                overflowY: 'auto',
                padding: '0.4rem 0',
              }}>
                <div style={{ 
                  padding: '0.5rem 0.85rem', 
                  fontSize: '0.7rem', 
                  fontWeight: 700, 
                  color: 'var(--text-muted)', 
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <span>SELECT 1 OR MULTI-SOURCE</span>
                  <span className="mono">{MODES_CONFIG.length} PRESETS</span>
                </div>

                {/* Quick Multi-Source Bundles */}
                <div style={{
                  padding: '0.45rem 0.85rem',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  gap: '0.35rem',
                  flexWrap: 'wrap',
                  backgroundColor: 'var(--bg-card)'
                }}>
                  <button
                    type="button"
                    className="bw-btn bw-btn-sm"
                    style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }}
                    onClick={() => {
                      onSelectModes(['shopify_orders', 'shopify_inventory', 'shopify_checkouts']);
                      setIsSourceMenuOpen(false);
                    }}
                  >
                    + Shopify Stack (3)
                  </button>
                  <button
                    type="button"
                    className="bw-btn bw-btn-sm"
                    style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }}
                    onClick={() => {
                      onSelectModes(['shopify_orders', 'shopify_inventory', 'shopify_checkouts', 'ecommerce']);
                      setIsSourceMenuOpen(false);
                    }}
                  >
                    + All Commerce (4)
                  </button>
                </div>

                <div style={{ padding: '0.3rem 0' }}>
                  {MODES_CONFIG.map(m => {
                    const isSelected = activeModes.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        onClick={() => {
                          onSelectMode(m.id);
                          setIsSourceMenuOpen(false);
                        }}
                        style={{
                          padding: '0.55rem 0.85rem',
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: '0.65rem',
                          cursor: 'pointer',
                          backgroundColor: isSelected ? 'var(--bg-card-hover)' : 'transparent',
                          borderLeft: isSelected ? '3px solid var(--accent-solid)' : '3px solid transparent',
                          transition: 'background-color 0.15s ease'
                        }}
                        onMouseEnter={(e) => {
                          if (!isSelected) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                        }}
                        onMouseLeave={(e) => {
                          if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'flex-start' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            onClick={(e) => toggleMultiMode(e, m.id)}
                            title="Check to combine multiple datasources simultaneously"
                            style={{ marginTop: 4, cursor: 'pointer' }}
                          />
                          <div style={{ 
                            marginTop: 2, 
                            color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)' 
                          }}>
                            {ICON_MAP[m.icon]}
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <span style={{ fontSize: '0.8rem', fontWeight: isSelected ? 700 : 600, color: 'var(--text-primary)' }}>
                                {m.name}
                              </span>
                              <span className="mono" style={{ fontSize: '0.625rem', color: 'var(--text-muted)' }}>
                                {m.category}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.25 }}>
                              {m.description}
                            </div>
                          </div>
                        </div>

                        {isSelected && <Check size={14} style={{ color: 'var(--accent-solid)', flexShrink: 0, marginTop: 4 }} />}
                      </div>
                    );
                  })}
                </div>

                <div style={{
                  padding: '0.5rem 0.85rem',
                  borderTop: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-card)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Need external REST / WS / SSE?</span>
                  <button
                    className="bw-btn bw-btn-sm bw-btn-solid"
                    style={{ fontSize: '0.675rem', padding: '0.2rem 0.5rem' }}
                    onClick={() => {
                      setIsSourceMenuOpen(false);
                      onOpenExternalModal();
                    }}
                  >
                    <Globe size={11} />
                    <span>External URL</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Active External Feed URL Pill */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.25rem 0.65rem',
            backgroundColor: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 6,
            fontSize: '0.725rem'
          }}>
            <Globe size={12} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: '0.675rem', fontWeight: 700, color: 'var(--text-muted)' }}>FEED URL:</span>
            <span className="mono" style={{ color: 'var(--text-primary)', maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
              {externalFeedUrl}
            </span>
            <button
              onClick={handleCopyExternalFeed}
              className={`bw-btn bw-btn-sm ${copiedUri ? 'bw-btn-solid' : ''}`}
              style={{ padding: '0.15rem 0.5rem', fontSize: '0.675rem', gap: 3, fontWeight: 700 }}
              title="Copy live data stream URL to paste in your other website"
            >
              {copiedUri ? <Check size={11} /> : <Copy size={11} />}
              <span>{copiedUri ? 'COPIED!' : 'COPY'}</span>
            </button>
            {onToggleUrlBar && (
              <button
                onClick={onToggleUrlBar}
                className="bw-btn bw-btn-sm"
                style={{ 
                  fontSize: '0.625rem', 
                  padding: '0.1rem 0.45rem', 
                  backgroundColor: showUrlBar ? 'var(--accent-solid)' : 'transparent',
                  color: showUrlBar ? 'var(--accent-inverted)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
                title="Toggle Custom URL & Presets Connection Bar"
              >
                {showUrlBar ? 'HIDE' : 'CONFIG'}
              </button>
            )}
          </div>
        </div>

        {/* Right: Navigation Tabs */}
        <div className="tab-group" style={{ flexWrap: 'wrap' }}>
          {(['dashboard', 'outgoing', 'table', 'anomalies', 'profiler', 'terminal'] as ViewTab[]).map(tab => {
            const isActive = activeTab === tab;
            const isAnomalyTab = tab === 'anomalies';
            const isOutgoingTab = tab === 'outgoing';
            const count = isAnomalyTab ? stats.anomaliesDetected : null;

            return (
              <button
                key={tab}
                className={`tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => onSelectTab(tab)}
              >
                {isOutgoingTab && <Send size={11} />}
                <span>
                  {tab === 'table'
                    ? 'STREAM LEDGER'
                    : tab === 'outgoing'
                    ? 'OUTGOING & THROTTLE'
                    : tab.toUpperCase()}
                </span>
                {isOutgoingTab && outboundRunning && <span className="live-dot" style={{ marginLeft: 2 }} />}
                {count !== null && count > 0 && (
                  <span className="bw-badge bw-badge-danger" style={{ fontSize: '0.6rem', padding: '0.05rem 0.35rem', marginLeft: 3 }}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
export default Header;
