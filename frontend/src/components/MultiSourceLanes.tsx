import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  StepForward,
  RotateCcw,
  Copy,
  Check,
  Send,
  X,
  Eye,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import type { StreamModeId, StreamRecord } from '../types';
import {
  MODES_CONFIG,
  streamService,
  getExternalStreamUrl,
  getWsBaseUrl,
  getApiBaseUrl,
} from '../services/streamService';

interface MultiSourceLanesProps {
  modes: StreamModeId[];
  backendOnline: boolean;
  onSelectRecord: (rec: StreamRecord) => void;
  onRemoveMode: (mode: StreamModeId) => void;
  onUpdateModes: (modes: StreamModeId[]) => void;
  onOpenOutgoingForMode: (mode: StreamModeId) => void;
}

interface LaneProps {
  mode: StreamModeId;
  backendOnline: boolean;
  globalCommandSeq: { cmd: 'start' | 'pause' | 'clear'; seq: number } | null;
  canRemove: boolean;
  onSelectRecord: (rec: StreamRecord) => void;
  onRemove: () => void;
  onOpenOutgoing: () => void;
}

const LANE_INTERVALS = [
  { label: '50ms', val: 0.05 },
  { label: '250ms', val: 0.25 },
  { label: '500ms', val: 0.5 },
  { label: '1s', val: 1.0 },
  { label: '2s', val: 2.0 },
];

const DatasourceLaneCard: React.FC<LaneProps> = ({
  mode,
  backendOnline,
  globalCommandSeq,
  canRemove,
  onSelectRecord,
  onRemove,
  onOpenOutgoing,
}) => {
  const [isPaused, setIsPaused] = useState(true);
  const [intervalSec, setIntervalSec] = useState(1.0);
  const [protocol, setProtocol] = useState<'sse' | 'ws' | 'rest'>('sse');
  const [records, setRecords] = useState<StreamRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [anomalyCount, setAnomalyCount] = useState(0);
  const [copied, setCopied] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<any>(null);
  const engineRef = useRef(streamService.createLaneEngine(mode));

  const meta = MODES_CONFIG.find(m => m.id === mode);
  const feedUrl = getExternalStreamUrl(mode, protocol, intervalSec);

  const pushRecord = useCallback((rec: StreamRecord) => {
    setTotalCount(c => c + 1);
    if (rec._anomaly_injected || rec.status === 'CRITICAL' || rec.threat_level === 'CRITICAL') {
      setAnomalyCount(a => a + 1);
    }
    setRecords(prev => [rec, ...prev.slice(0, 29)]);
  }, []);

  const stopConnections = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Respond to parent "Start All / Pause All / Clear All" commands
  useEffect(() => {
    if (!globalCommandSeq) return;
    if (globalCommandSeq.cmd === 'start') setIsPaused(false);
    else if (globalCommandSeq.cmd === 'pause') setIsPaused(true);
    else if (globalCommandSeq.cmd === 'clear') {
      setRecords([]);
      setTotalCount(0);
      setAnomalyCount(0);
      if (backendOnline) {
        fetch(`${getApiBaseUrl()}/api/lanes/${encodeURIComponent(mode)}/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'clear' }),
        }).catch(() => {});
      }
    }
  }, [globalCommandSeq, backendOnline, mode]);

  // Independent stream connection per lane
  useEffect(() => {
    stopConnections();
    if (backendOnline) {
      fetch(`${getApiBaseUrl()}/api/lanes/${encodeURIComponent(mode)}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: isPaused ? 'pause' : 'start' }),
      }).catch(() => {});
    }
    if (isPaused) return;

    if (backendOnline) {
      const ws = new WebSocket(`${getWsBaseUrl()}/ws/feed?mode=${encodeURIComponent(mode)}&interval=${intervalSec}&apply_shaper=false`);
      wsRef.current = ws;
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          const rec = parsed.data || parsed;
          if (rec) pushRecord(rec);
        } catch {
          // ignore
        }
      };
      ws.onerror = () => {
        stopConnections();
        timerRef.current = setInterval(() => {
          pushRecord(engineRef.current.nextRecord());
        }, intervalSec * 1000);
      };
    } else {
      timerRef.current = setInterval(() => {
        pushRecord(engineRef.current.nextRecord());
      }, intervalSec * 1000);
    }

    return () => {
      stopConnections();
    };
  }, [isPaused, intervalSec, backendOnline, mode, pushRecord, stopConnections]);

  const handleStep = async () => {
    if (backendOnline) {
      try {
        const res = await fetch(`${getApiBaseUrl()}/api/record?mode=${encodeURIComponent(mode)}&apply_shaper=false`);
        if (res.ok) {
          const rec = await res.json();
          pushRecord(rec);
          return;
        }
      } catch {
        // fallback below
      }
    }
    pushRecord(engineRef.current.nextRecord());
  };

  const handleClear = () => {
    setRecords([]);
    setTotalCount(0);
    setAnomalyCount(0);
    if (backendOnline) {
      fetch(`${getApiBaseUrl()}/api/lanes/${encodeURIComponent(mode)}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear' }),
      }).catch(() => {});
    }
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(feedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const getPreview = (rec: StreamRecord) => {
    if (rec.order_number && rec.total_price !== undefined) return `${rec.order_number} • $${Number(rec.total_price).toFixed(2)} • ${rec.webhook_topic}`;
    if (rec.sku && rec.available_qty !== undefined) return `${rec.sku} • ${rec.available_qty} avail (${rec.stock_status})`;
    if (rec.checkout_token && rec.cart_value !== undefined) return `${rec.event_stage} • $${Number(rec.cart_value).toFixed(2)} • ${rec.gateway_latency_ms}ms`;
    if (rec.event_type && rec.product_name) return `${rec.event_type} • ${rec.product_name} • $${rec.revenue || rec.price || 0}`;
    if (rec.ticker && rec.price !== undefined) return `${rec.ticker} • $${Number(rec.price).toFixed(2)} • vol ${rec.volume}`;
    if (rec.sensor_id && rec.value !== undefined) return `${rec.sensor_id} • ${rec.value} ${rec.unit || ''}`;
    if (rec.city && rec.temp_c !== undefined) return `${rec.city} • ${rec.temp_c}°C (${rec.condition})`;
    const firstKey = Object.keys(rec).find(k => !k.startsWith('_'));
    return firstKey ? `${firstKey}: ${rec[firstKey]}` : 'Record';
  };

  const latest = records[0];

  return (
    <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {/* Lane Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.6rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {!isPaused && <span className="live-dot" />}
            <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>{meta?.name || mode.toUpperCase()}</span>
            <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>{mode}</span>
            {anomalyCount > 0 && (
              <span className="bw-badge bw-badge-danger mono" style={{ fontSize: '0.625rem' }}>
                <AlertTriangle size={10} /> {anomalyCount}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            {meta?.description}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
          <span className="bw-badge mono" style={{ fontSize: '0.675rem' }}>{totalCount} REC</span>
          {canRemove && (
            <button
              type="button"
              className="bw-btn bw-btn-icon"
              onClick={onRemove}
              title={`Remove ${mode} from active sources`}
              style={{ padding: '0.25rem' }}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Independent Controls Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.45rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <button
            type="button"
            className={`bw-btn bw-btn-sm ${isPaused ? 'bw-btn-solid' : ''}`}
            onClick={() => setIsPaused(p => !p)}
            style={{ fontWeight: 700, minWidth: 82 }}
          >
            {isPaused ? <Play size={12} fill="currentColor" /> : <Pause size={12} fill="currentColor" />}
            <span>{isPaused ? 'START' : 'PAUSE'}</span>
          </button>

          <button type="button" className="bw-btn bw-btn-icon" onClick={handleStep} title="Step 1 record">
            <StepForward size={13} />
          </button>

          <button type="button" className="bw-btn bw-btn-icon" onClick={handleClear} title="Clear this source's buffer">
            <RotateCcw size={13} />
          </button>
        </div>

        {/* Independent Speed Selector */}
        <div className="tab-group">
          {LANE_INTERVALS.map(i => (
            <button
              key={i.label}
              type="button"
              className={`tab-btn ${Math.abs(intervalSec - i.val) < 0.005 ? 'active' : ''}`}
              style={{ padding: '0.18rem 0.4rem', fontSize: '0.65rem' }}
              onClick={() => setIntervalSec(i.val)}
            >
              {i.label}
            </button>
          ))}
        </div>
      </div>

      {/* Independent Feed URL Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '0.28rem 0.45rem' }}>
        <div className="tab-group" style={{ padding: 2 }}>
          {(['sse', 'ws', 'rest'] as const).map(p => (
            <button
              key={p}
              type="button"
              className={`tab-btn ${protocol === p ? 'active' : ''}`}
              onClick={() => setProtocol(p)}
              style={{ padding: '0.12rem 0.38rem', fontSize: '0.625rem' }}
            >
              {p.toUpperCase()}
            </button>
          ))}
        </div>
        <input
          type="text"
          readOnly
          value={feedUrl}
          onClick={(e) => (e.target as HTMLInputElement).select()}
          className="mono"
          style={{ flex: 1, minWidth: 100, background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '0.7rem' }}
        />
        <button type="button" className="bw-btn bw-btn-sm" onClick={handleCopyUrl} style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }}>
          {copied ? <Check size={11} /> : <Copy size={11} />}
          <span>{copied ? 'COPIED' : 'COPY'}</span>
        </button>
        <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={onOpenOutgoing} style={{ fontSize: '0.65rem', padding: '0.18rem 0.5rem' }} title={`Configure Outgoing Push / 429 Throttle for ${mode}`}>
          <Send size={10} />
          <span>Throttle</span>
        </button>
      </div>

      {/* Latest Snapshot Strip */}
      {latest && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', fontSize: '0.675rem' }} className="mono">
          {Object.entries(latest)
            .filter(([k]) => !k.startsWith('_') && k !== 'tick')
            .slice(0, 4)
            .map(([k, v]) => (
              <span key={k} className="bw-badge bw-badge-outline" style={{ fontSize: '0.65rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}:</span> {String(v ?? 'null')}
              </span>
            ))}
        </div>
      )}

      {/* Independent Live Records List */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 6, maxHeight: 200, minHeight: 120, overflowY: 'auto' }}>
        {records.length === 0 ? (
          <div style={{ padding: '1.75rem 1rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {isPaused ? 'Paused — press START or STEP for this datasource.' : 'Connecting...'}
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.7rem', textAlign: 'left' }}>
            <tbody>
              {records.map((rec, idx) => {
                const isAnom = !!rec._anomaly_injected || rec.status === 'CRITICAL' || rec.threat_level === 'CRITICAL';
                return (
                  <tr
                    key={`${rec._record_id || idx}_${idx}`}
                    onClick={() => onSelectRecord(rec)}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      backgroundColor: isAnom ? 'var(--danger-bg)' : idx === 0 ? 'var(--bg-card-hover)' : 'transparent',
                    }}
                  >
                    <td className="mono" style={{ padding: '0.32rem 0.5rem', color: 'var(--text-muted)', width: 55 }}>
                      #{rec._record_id || (totalCount - idx)}
                    </td>
                    <td className="mono" style={{ padding: '0.32rem 0.5rem', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {getPreview(rec)}
                    </td>
                    <td style={{ padding: '0.32rem 0.5rem', textAlign: 'right', width: 70 }}>
                      <span className={`bw-badge ${isAnom ? 'bw-badge-danger' : 'bw-badge-outline'}`} style={{ fontSize: '0.6rem', padding: '0.08rem 0.3rem' }}>
                        {isAnom ? 'ALERT' : 'OK'}
                      </span>
                    </td>
                    <td style={{ padding: '0.32rem 0.4rem', textAlign: 'center', width: 28 }}>
                      <Eye size={11} style={{ color: 'var(--text-muted)' }} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export const MultiSourceLanes: React.FC<MultiSourceLanesProps> = ({
  modes,
  backendOnline,
  onSelectRecord,
  onRemoveMode,
  onUpdateModes,
  onOpenOutgoingForMode,
}) => {
  const [globalCmd, setGlobalCmd] = useState<{ cmd: 'start' | 'pause' | 'clear'; seq: number } | null>(null);

  const issueAll = (cmd: 'start' | 'pause' | 'clear') => {
    setGlobalCmd(prev => ({ cmd, seq: (prev?.seq || 0) + 1 }));
  };

  const toggleSourceChip = (id: StreamModeId) => {
    if (modes.includes(id)) {
      if (modes.length > 1) onRemoveMode(id);
    } else {
      onUpdateModes([...modes, id]);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Control Bar */}
      <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Layers size={16} />
            <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>
              INDEPENDENT DATASOURCE LANES ({modes.length} SELECTED)
            </span>
            <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.65rem' }}>
              SEPARATE CONTROLS • SEPARATE URLS • SEPARATE STREAMS
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={() => issueAll('start')}>
              <Play size={11} fill="currentColor" />
              <span>Start All</span>
            </button>
            <button type="button" className="bw-btn bw-btn-sm" onClick={() => issueAll('pause')}>
              <Pause size={11} fill="currentColor" />
              <span>Pause All</span>
            </button>
            <button type="button" className="bw-btn bw-btn-sm" onClick={() => issueAll('clear')}>
              <RotateCcw size={11} />
              <span>Clear All</span>
            </button>
          </div>
        </div>

        {/* Quick Chip Strip to add/remove sources separately */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.675rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: 4 }}>SOURCES:</span>
          {MODES_CONFIG.map(m => {
            const active = modes.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleSourceChip(m.id)}
                className={`bw-btn bw-btn-sm ${active ? 'bw-btn-solid' : ''}`}
                style={{ fontSize: '0.675rem', padding: '0.2rem 0.5rem' }}
              >
                <span>{active ? '✓' : '+'}</span>
                <span>{m.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive Grid of Completely Separate Datasource Panels */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))',
        gap: '1rem',
      }}>
        {modes.map(m => (
          <DatasourceLaneCard
            key={m}
            mode={m}
            backendOnline={backendOnline}
            globalCommandSeq={globalCmd}
            canRemove={modes.length > 1}
            onSelectRecord={onSelectRecord}
            onRemove={() => onRemoveMode(m)}
            onOpenOutgoing={() => onOpenOutgoingForMode(m)}
          />
        ))}
      </div>
    </div>
  );
};
export default MultiSourceLanes;
