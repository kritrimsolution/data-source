import React, { useState, useMemo } from 'react';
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
  Table2,
  ExternalLink,
} from 'lucide-react';
import type { StreamModeId, StreamRecord, LaneState } from '../types';
import {
  MODES_CONFIG,
  multiLaneService,
  getExternalStreamUrl,
} from '../services/streamService';

interface MultiSourceLanesProps {
  modes: StreamModeId[];
  lanes: Record<string, LaneState>;
  onSelectRecord: (rec: StreamRecord) => void;
  onRemoveMode: (mode: StreamModeId) => void;
  onUpdateModes: (modes: StreamModeId[]) => void;
  onOpenOutgoingForMode: (mode: StreamModeId) => void;
  onOpenFullTableForMode: (mode: StreamModeId) => void;
}

const LANE_INTERVALS = [
  { label: '50ms', val: 0.05 },
  { label: '250ms', val: 0.25 },
  { label: '500ms', val: 0.5 },
  { label: '1s', val: 1.0 },
  { label: '2s', val: 2.0 },
];

interface LaneCardProps {
  mode: StreamModeId;
  lane: LaneState | undefined;
  canRemove: boolean;
  onSelectRecord: (rec: StreamRecord) => void;
  onRemove: () => void;
  onOpenOutgoing: () => void;
  onOpenFullTable: () => void;
}

const DatasourceLaneCard: React.FC<LaneCardProps> = ({
  mode,
  lane,
  canRemove,
  onSelectRecord,
  onRemove,
  onOpenOutgoing,
  onOpenFullTable,
}) => {
  const [protocol, setProtocol] = useState<'sse' | 'ws' | 'rest'>('sse');
  const [copied, setCopied] = useState(false);
  const [showFullColumns, setShowFullColumns] = useState(false);

  const isPaused = lane ? lane.isPaused : true;
  const intervalSec = lane ? lane.interval : 1.0;
  const records = useMemo(() => (lane ? [...lane.records].reverse() : []), [lane]);
  const totalCount = lane ? lane.totalCount : 0;
  const anomalyCount = lane ? lane.anomalyCount : 0;

  const meta = MODES_CONFIG.find(m => m.id === mode);
  const feedUrl = getExternalStreamUrl(mode, protocol, intervalSec);

  const columns = useMemo(() => {
    if (!showFullColumns || records.length === 0) return [];
    const keys = new Set<string>();
    records.slice(0, 15).forEach(r => {
      Object.keys(r).forEach(k => {
        if (!k.startsWith('_')) keys.add(k);
      });
    });
    return Array.from(keys);
  }, [showFullColumns, records]);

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

  return (
    <div
      className="bw-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        gridColumn: showFullColumns ? '1 / -1' : undefined,
      }}
    >
      {/* Lane Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.55rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {!isPaused && <span className="live-dot" />}
            <span style={{ fontWeight: 800, fontSize: '0.925rem' }}>{meta?.name || mode.toUpperCase()}</span>
            <span className={`bw-badge mono ${isPaused ? 'bw-badge-outline' : 'bw-badge-live'}`} style={{ fontSize: '0.625rem' }}>
              {isPaused ? 'PAUSED' : 'RUNNING'}
            </span>
            {anomalyCount > 0 && (
              <span className="bw-badge bw-badge-danger mono" style={{ fontSize: '0.625rem' }}>
                <AlertTriangle size={10} /> {anomalyCount}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            {meta?.description}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
          <span className="bw-badge mono" style={{ fontSize: '0.675rem' }}>{totalCount} rows</span>
          {canRemove && (
            <button
              type="button"
              className="bw-btn bw-btn-icon"
              onClick={onRemove}
              title={`Remove ${meta?.name || mode}`}
              style={{ padding: '0.25rem' }}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Controls Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.45rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`bw-btn bw-btn-sm ${isPaused ? 'bw-btn-solid' : ''}`}
            onClick={() => multiLaneService.toggleLane(mode)}
            style={{ fontWeight: 700, minWidth: 84 }}
          >
            {isPaused ? <Play size={12} fill="currentColor" /> : <Pause size={12} fill="currentColor" />}
            <span>{isPaused ? 'Start' : 'Pause'}</span>
          </button>

          <button type="button" className="bw-btn bw-btn-sm" onClick={() => multiLaneService.stepLane(mode)} title="Add 1 record">
            <StepForward size={12} />
            <span>Step</span>
          </button>

          <button type="button" className="bw-btn bw-btn-sm" onClick={() => multiLaneService.clearLane(mode)} title="Clear records">
            <RotateCcw size={12} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <div className="tab-group">
            {LANE_INTERVALS.map(i => (
              <button
                key={i.label}
                type="button"
                className={`tab-btn ${Math.abs(intervalSec - i.val) < 0.005 ? 'active' : ''}`}
                style={{ padding: '0.18rem 0.4rem', fontSize: '0.65rem' }}
                onClick={() => multiLaneService.setLaneInterval(mode, i.val)}
              >
                {i.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`bw-btn bw-btn-sm ${showFullColumns ? 'bw-btn-solid' : ''}`}
            onClick={() => setShowFullColumns(v => !v)}
            title="Toggle between compact summary and full columns inline"
          >
            <Table2 size={12} />
            <span>{showFullColumns ? 'Compact' : 'Full Columns'}</span>
          </button>

          <button
            type="button"
            className="bw-btn bw-btn-sm"
            onClick={onOpenFullTable}
            title="Open in Full Table tab"
          >
            <ExternalLink size={12} />
            <span>Full Tab</span>
          </button>
        </div>
      </div>

      {/* Independent API / Stream URL Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '0.28rem 0.45rem', flexWrap: 'wrap' }}>
        <div className="tab-group" style={{ padding: 2 }}>
          {(['sse', 'ws', 'rest'] as const).map(p => (
            <button
              key={p}
              type="button"
              className={`tab-btn ${protocol === p ? 'active' : ''}`}
              onClick={() => setProtocol(p)}
              style={{ padding: '0.12rem 0.4rem', fontSize: '0.65rem' }}
            >
              {p === 'rest' ? 'REST' : p.toUpperCase()}
            </button>
          ))}
        </div>
        <input
          type="text"
          readOnly
          value={feedUrl}
          onClick={(e) => (e.target as HTMLInputElement).select()}
          className="mono"
          style={{ flex: 1, minWidth: 140, background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '0.7rem' }}
        />
        <button type="button" className="bw-btn bw-btn-sm" onClick={handleCopyUrl} style={{ fontSize: '0.65rem', padding: '0.18rem 0.5rem' }}>
          {copied ? <Check size={11} /> : <Copy size={11} />}
          <span>{copied ? 'Copied' : 'Copy URL'}</span>
        </button>
        <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={onOpenOutgoing} style={{ fontSize: '0.65rem', padding: '0.18rem 0.55rem' }}>
          <Send size={10} />
          <span>Rate Limit</span>
        </button>
      </div>

      {/* Live Table (Compact OR Full Columns) */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 6, maxHeight: showFullColumns ? 340 : 210, minHeight: 120, overflow: 'auto' }}>
        {records.length === 0 ? (
          <div style={{ padding: '1.75rem 1rem', textAlign: 'center', fontSize: '0.775rem', color: 'var(--text-muted)' }}>
            {isPaused ? 'Paused — click Start or Step to generate data.' : 'Waiting for data...'}
          </div>
        ) : showFullColumns ? (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.725rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-muted)', position: 'sticky', top: 0 }}>
                <th style={{ padding: '0.4rem 0.6rem' }}>#</th>
                {columns.map(col => (
                  <th key={col} style={{ padding: '0.4rem 0.6rem', whiteSpace: 'nowrap', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                    {col}
                  </th>
                ))}
                <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {records.slice(0, 60).map((rec, idx) => {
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
                    <td className="mono" style={{ padding: '0.35rem 0.6rem', color: 'var(--text-muted)' }}>#{rec._record_id || (totalCount - idx)}</td>
                    {columns.map(col => (
                      <td key={col} className={typeof rec[col] === 'number' ? 'mono' : ''} style={{ padding: '0.35rem 0.6rem', whiteSpace: 'nowrap' }}>
                        {rec[col] === null || rec[col] === undefined ? <span style={{ color: 'var(--text-muted)' }}>null</span> : String(rec[col])}
                      </td>
                    ))}
                    <td style={{ padding: '0.35rem 0.6rem', textAlign: 'right' }}>
                      <span className={`bw-badge ${isAnom ? 'bw-badge-danger' : 'bw-badge-outline'}`} style={{ fontSize: '0.6rem' }}>
                        {isAnom ? (rec._anomaly_injected || 'ALERT') : 'OK'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.725rem', textAlign: 'left' }}>
            <tbody>
              {records.slice(0, 30).map((rec, idx) => {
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
                    <td className="mono" style={{ padding: '0.35rem 0.55rem', color: 'var(--text-muted)', width: 55 }}>
                      #{rec._record_id || (totalCount - idx)}
                    </td>
                    <td className="mono" style={{ padding: '0.35rem 0.55rem', maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {getPreview(rec)}
                    </td>
                    <td style={{ padding: '0.35rem 0.55rem', textAlign: 'right', width: 75 }}>
                      <span className={`bw-badge ${isAnom ? 'bw-badge-danger' : 'bw-badge-outline'}`} style={{ fontSize: '0.6rem', padding: '0.08rem 0.3rem' }}>
                        {isAnom ? 'ALERT' : 'OK'}
                      </span>
                    </td>
                    <td style={{ padding: '0.35rem 0.4rem', textAlign: 'center', width: 28 }}>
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
  lanes,
  onSelectRecord,
  onRemoveMode,
  onUpdateModes,
  onOpenOutgoingForMode,
  onOpenFullTableForMode,
}) => {
  const toggleSourceChip = (id: StreamModeId) => {
    if (modes.includes(id)) {
      if (modes.length > 1) onRemoveMode(id);
    } else {
      onUpdateModes([...modes, id]);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Simple Top Bar */}
      <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Layers size={16} />
            <span style={{ fontWeight: 800, fontSize: '0.925rem' }}>
              {modes.length} Datasources (Separate Streams)
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Each source runs independently and stays running when you switch tabs.
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={() => multiLaneService.startAll(modes)}>
              <Play size={11} fill="currentColor" />
              <span>Start All</span>
            </button>
            <button type="button" className="bw-btn bw-btn-sm" onClick={() => multiLaneService.pauseAll(modes)}>
              <Pause size={11} fill="currentColor" />
              <span>Pause All</span>
            </button>
            <button type="button" className="bw-btn bw-btn-sm" onClick={() => multiLaneService.clearAll(modes)}>
              <RotateCcw size={11} />
              <span>Clear All</span>
            </button>
          </div>
        </div>

        {/* Source Chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: 4 }}>Sources:</span>
          {MODES_CONFIG.map(m => {
            const active = modes.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleSourceChip(m.id)}
                className={`bw-btn bw-btn-sm ${active ? 'bw-btn-solid' : ''}`}
                style={{ fontSize: '0.7rem', padding: '0.22rem 0.55rem' }}
              >
                <span>{active ? '✓' : '+'}</span>
                <span>{m.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))',
        gap: '1rem',
      }}>
        {modes.map(m => (
          <DatasourceLaneCard
            key={m}
            mode={m}
            lane={lanes[m]}
            canRemove={modes.length > 1}
            onSelectRecord={onSelectRecord}
            onRemove={() => onRemoveMode(m)}
            onOpenOutgoing={() => onOpenOutgoingForMode(m)}
            onOpenFullTable={() => onOpenFullTableForMode(m)}
          />
        ))}
      </div>
    </div>
  );
};
export default MultiSourceLanes;
