import React, { useState, useMemo } from 'react';
import { Search, AlertTriangle, ArrowUpDown, Copy, Check, ExternalLink, Eye, Activity, Play, Pause, StepForward } from 'lucide-react';
import type { StreamRecord, StreamModeId, LaneState } from '../types';
import { MODES_CONFIG, multiLaneService } from '../services/streamService';

interface StreamTableProps {
  records: StreamRecord[];
  onSelectRecord: (record: StreamRecord) => void;
  compact?: boolean;
  onViewFullTable?: () => void;
  title?: string;
  subtitleBadge?: string;
  headerActions?: React.ReactNode;
}

export const StreamTable: React.FC<StreamTableProps> = ({ 
  records, 
  onSelectRecord, 
  compact = false,
  onViewFullTable,
  title,
  subtitleBadge,
  headerActions,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyAnomalies, setOnlyAnomalies] = useState(false);
  const [sortField, setSortField] = useState<string>('_record_id');
  const [sortAsc, setSortAsc] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Discover columns from records
  const columns = useMemo(() => {
    if (!records || records.length === 0) return [];
    const keys = new Set<string>();
    records.slice(-20).forEach(r => {
      Object.keys(r).forEach(k => {
        if (!k.startsWith('_')) keys.add(k);
      });
    });
    return Array.from(keys);
  }, [records]);

  // Filter & sort
  const filteredRecords = useMemo(() => {
    let list = [...records];

    if (onlyAnomalies) {
      list = list.filter(r => r._anomaly_injected || r.status === 'CRITICAL' || r.threat_level === 'CRITICAL');
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(r => JSON.stringify(r).toLowerCase().includes(q));
    }

    list.sort((a, b) => {
      const valA = a[sortField];
      const valB = b[sortField];
      if (valA === undefined) return 1;
      if (valB === undefined) return -1;
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });

    return list.slice(0, compact ? 60 : 150);
  }, [records, searchTerm, onlyAnomalies, sortField, sortAsc, compact]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleCopyJson = (e: React.MouseEvent, rec: StreamRecord) => {
    e.stopPropagation();
    navigator.clipboard.writeText(JSON.stringify(rec, null, 2));
    if (rec._record_id) {
      setCopiedId(rec._record_id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  };

  // Helper to extract a readable primary preview for compact mode
  const getPrimaryMetricPreview = (rec: StreamRecord) => {
    if (rec.order_number && rec.total_price !== undefined) return `${rec.order_number}: $${Number(rec.total_price).toFixed(2)} (${rec.webhook_topic || 'order'})`;
    if (rec.sku && rec.available_qty !== undefined) return `${rec.sku}: ${rec.available_qty} avail (${rec.stock_status || ''})`;
    if (rec.checkout_token && rec.cart_value !== undefined) return `${rec.event_stage}: $${Number(rec.cart_value).toFixed(2)} (${rec.gateway || ''})`;
    if (rec.event_type && rec.product_name) return `${rec.event_type}: ${rec.product_name} ($${rec.revenue || rec.price || 0})`;
    if (rec.ticker && rec.price !== undefined) return `${rec.ticker}: $${Number(rec.price).toFixed(2)}`;
    if (rec.device_id && rec.value !== undefined) return `${rec.device_id}: ${rec.value} ${rec.unit || ''}`;
    if (rec.sensor_id && rec.value !== undefined) return `${rec.sensor_id}: ${rec.value} ${rec.unit || ''}`;
    if (rec.order_id && rec.revenue !== undefined) return `Order #${rec.order_id}: $${Number(rec.revenue).toFixed(2)}`;
    if (rec.bowler && rec.runs !== undefined) return `${rec.bowler} → ${rec.batsman}: ${rec.runs} runs`;
    if (rec.city && rec.temp_c !== undefined) return `${rec.city}: ${rec.temp_c}°C (${rec.condition || ''})`;
    if (rec.hashtag) return `${rec.hashtag}: ${rec.likes || 0} likes`;
    if (rec.ip_address) return `${rec.ip_address} (${rec.protocol || 'TCP'})`;
    if (rec.patient_id) return `${rec.patient_id}: HR ${rec.heart_rate_bpm || '--'} bpm`;
    // fallback first numeric or string property
    const firstKey = Object.keys(rec).find(k => !k.startsWith('_'));
    return firstKey ? `${firstKey}: ${rec[firstKey]}` : 'Telemetry Data';
  };

  return (
    <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', height: compact ? '100%' : 'auto' }}>
      {/* Table Controls Header */}
      <div className="bw-card-header" style={{ marginBottom: 0, flexWrap: 'wrap', gap: '0.5rem' }}>
        <div className="bw-card-title">
          <Activity size={14} />
          <span>{title || (compact ? 'LIVE STREAM ACTIVITY' : 'FULL DATA TABLE')}</span>
          {subtitleBadge && (
            <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>{subtitleBadge}</span>
          )}
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            [{filteredRecords.length} / {records.length}]
          </span>
        </div>

        {/* Filter controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {headerActions}
          {/* Search Input */}
          <div style={{ position: 'relative', width: compact ? 130 : 180 }}>
            <Search size={11} style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search..."
              className="mono"
              style={{
                width: '100%',
                padding: '0.25rem 0.4rem 0.25rem 1.4rem',
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 4,
                color: 'var(--text-primary)',
                fontSize: '0.725rem',
                outline: 'none'
              }}
            />
          </div>

          {/* Anomaly Only Toggle */}
          <button
            className={`bw-btn bw-btn-sm ${onlyAnomalies ? 'bw-btn-solid' : ''}`}
            onClick={() => setOnlyAnomalies(!onlyAnomalies)}
            style={{ fontSize: '0.675rem', padding: '0.2rem 0.5rem' }}
            title="Filter anomalies only"
          >
            <AlertTriangle size={11} />
            <span>ANOMALIES</span>
          </button>

          {/* Full Table View Link if compact */}
          {compact && onViewFullTable && (
            <button
              className="bw-btn bw-btn-sm"
              onClick={onViewFullTable}
              style={{ fontSize: '0.675rem', padding: '0.2rem 0.5rem' }}
              title="Expand to Full Screen Spreadsheet Ledger"
            >
              <ExternalLink size={11} />
              <span>FULL LEDGER</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Area */}
      <div style={{ 
        overflowX: 'auto', 
        maxHeight: compact ? 560 : 650, 
        minHeight: compact ? 380 : 250,
        border: '1px solid var(--border-subtle)', 
        borderRadius: 6 
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.75rem' }}>
          <thead>
            <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-muted)', position: 'sticky', top: 0, zIndex: 10 }}>
              <th style={{ padding: '0.45rem 0.6rem', width: 55, cursor: 'pointer' }} onClick={() => handleSort('_record_id')}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--text-secondary)' }}>
                  <span>ID</span>
                  <ArrowUpDown size={10} />
                </div>
              </th>
              <th style={{ padding: '0.45rem 0.6rem', width: 85, cursor: 'pointer' }} onClick={() => handleSort('_timestamp')}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--text-secondary)' }}>
                  <span>TIME</span>
                  <ArrowUpDown size={10} />
                </div>
              </th>

              {compact ? (
                /* Compact columns */
                <>
                  <th style={{ padding: '0.45rem 0.6rem', color: 'var(--text-secondary)' }}>
                    STREAM SUMMARY
                  </th>
                  <th style={{ padding: '0.45rem 0.6rem', width: 90, textAlign: 'right', color: 'var(--text-secondary)' }}>
                    STATUS
                  </th>
                  <th style={{ padding: '0.45rem 0.4rem', width: 45, textAlign: 'center' }}>
                    ACTION
                  </th>
                </>
              ) : (
                /* Full columns */
                <>
                  {columns.map(col => (
                    <th key={col} style={{ padding: '0.45rem 0.6rem', cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={() => handleSort(col)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                        <span>{col}</span>
                        <ArrowUpDown size={10} />
                      </div>
                    </th>
                  ))}
                  <th style={{ padding: '0.45rem 0.6rem', width: 110, textAlign: 'right' }}>
                    STATUS / FLAGS
                  </th>
                  <th style={{ padding: '0.45rem 0.6rem', width: 40 }} />
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={compact ? 5 : columns.length + 4} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
                  {records.length === 0 ? 'Waiting for stream ingestion to start...' : 'No records match your filter criteria.'}
                </td>
              </tr>
            ) : (
              filteredRecords.map((rec, i) => {
                const isAnomaly = !!rec._anomaly_injected || rec.status === 'CRITICAL' || rec.threat_level === 'CRITICAL';
                const timeStr = rec._timestamp ? new Date(rec._timestamp * 1000).toLocaleTimeString() : '--:--:--';
                const isCopied = copiedId === rec._record_id;

                if (compact) {
                  return (
                    <tr
                      key={rec._record_id || i}
                      onClick={() => onSelectRecord(rec)}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        cursor: 'pointer',
                        backgroundColor: isAnomaly ? 'var(--danger-bg)' : i === 0 ? 'var(--bg-card-hover)' : 'transparent',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => {
                        if (!isAnomaly) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isAnomaly) e.currentTarget.style.backgroundColor = i === 0 ? 'var(--bg-card-hover)' : 'transparent';
                      }}
                    >
                      <td className="mono" style={{ padding: '0.45rem 0.6rem', fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                        #{rec._record_id || (records.length - i)}
                      </td>
                      <td className="mono" style={{ padding: '0.45rem 0.6rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', fontSize: '0.7rem' }}>
                        {timeStr}
                      </td>
                      <td style={{ padding: '0.45rem 0.6rem', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 240 }}>
                        {rec._source_mode && (
                          <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.6rem', padding: '0.05rem 0.3rem', marginRight: 6 }}>
                            {rec._source_mode}
                          </span>
                        )}
                        <span className="mono" style={{ fontSize: '0.725rem' }}>
                          {getPrimaryMetricPreview(rec)}
                        </span>
                      </td>
                      <td style={{ padding: '0.45rem 0.6rem', textAlign: 'right' }}>
                        {isAnomaly ? (
                          <span className="bw-badge bw-badge-danger" style={{ fontSize: '0.625rem', padding: '0.15rem 0.4rem' }}>
                            ⚡ {rec._anomaly_injected || rec.threat_type || 'ALERT'}
                          </span>
                        ) : (
                          <span className="bw-badge bw-badge-outline" style={{ fontSize: '0.625rem', padding: '0.15rem 0.4rem' }}>
                            OK
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.45rem 0.4rem', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          className="bw-btn bw-btn-icon"
                          style={{ padding: 4 }}
                          onClick={() => onSelectRecord(rec)}
                          title="Inspect deep telemetry JSON"
                        >
                          <Eye size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                }

                // Full spreadsheet view
                return (
                  <tr
                    key={rec._record_id || i}
                    onClick={() => onSelectRecord(rec)}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      backgroundColor: isAnomaly ? 'var(--danger-bg)' : i === 0 ? 'var(--bg-card-hover)' : 'transparent',
                      transition: 'background-color 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      if (!isAnomaly) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (!isAnomaly) e.currentTarget.style.backgroundColor = i === 0 ? 'var(--bg-card-hover)' : 'transparent';
                    }}
                  >
                    <td className="mono" style={{ padding: '0.45rem 0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                      #{rec._record_id || (records.length - i)}
                    </td>
                    <td className="mono" style={{ padding: '0.45rem 0.75rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                      {timeStr}
                    </td>

                    {columns.map(col => {
                      const val = rec[col];
                      const isNum = typeof val === 'number';
                      return (
                        <td key={col} className={isNum ? 'mono' : ''} style={{ padding: '0.45rem 0.75rem', whiteSpace: 'nowrap' }}>
                          {val === null || val === undefined ? (
                            <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>null</span>
                          ) : isNum ? (
                            val.toFixed(val > 1000 ? 0 : 2)
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}

                    <td style={{ padding: '0.45rem 0.75rem', textAlign: 'right' }}>
                      {isAnomaly ? (
                        <span className="bw-badge bw-badge-danger" style={{ fontSize: '0.65rem' }}>
                          ⚡ {rec._anomaly_injected || rec.threat_type || 'ALERT'}
                        </span>
                      ) : (
                        <span className="bw-badge bw-badge-outline" style={{ fontSize: '0.65rem' }}>
                          OK
                        </span>
                      )}
                    </td>

                    <td style={{ padding: '0.45rem 0.75rem', textAlign: 'center' }}>
                      <button
                        className="bw-btn bw-btn-icon"
                        style={{ padding: 4 }}
                        onClick={(e) => handleCopyJson(e, rec)}
                        title="Copy Record JSON"
                      >
                        {isCopied ? <Check size={11} /> : <Copy size={11} />}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface MultiSourceFullTablesProps {
  modes: StreamModeId[];
  lanes: Record<string, LaneState>;
  initialFilterMode?: StreamModeId | 'all';
  onSelectRecord: (record: StreamRecord) => void;
}

export const MultiSourceFullTables: React.FC<MultiSourceFullTablesProps> = ({
  modes,
  lanes,
  initialFilterMode = 'all',
  onSelectRecord,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<StreamModeId | 'all'>(initialFilterMode);
  const effectiveFilter = selectedFilter === 'all' || modes.includes(selectedFilter) ? selectedFilter : 'all';
  const visibleModes = effectiveFilter === 'all' ? modes : [effectiveFilter];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Clean Source Selector Strip */}
      <div className="bw-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem', padding: '0.75rem 1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: 4 }}>VIEW FULL TABLE:</span>
          <button
            type="button"
            className={`bw-btn bw-btn-sm ${effectiveFilter === 'all' ? 'bw-btn-solid' : ''}`}
            onClick={() => setSelectedFilter('all')}
          >
            All Sources ({modes.length})
          </button>
          {modes.map(m => {
            const lane = lanes[m];
            const meta = MODES_CONFIG.find(x => x.id === m);
            return (
              <button
                key={m}
                type="button"
                className={`bw-btn bw-btn-sm ${effectiveFilter === m ? 'bw-btn-solid' : ''}`}
                onClick={() => setSelectedFilter(m)}
              >
                {lane && !lane.isPaused && <span className="live-dot" />}
                <span>{meta?.name || m}</span>
                <span className="mono" style={{ opacity: 0.75 }}>({lane?.records.length || 0})</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={() => multiLaneService.startAll(modes)}>
            <Play size={11} fill="currentColor" />
            <span>Start All</span>
          </button>
          <button type="button" className="bw-btn bw-btn-sm" onClick={() => multiLaneService.pauseAll(modes)}>
            <Pause size={11} fill="currentColor" />
            <span>Pause All</span>
          </button>
        </div>
      </div>

      {/* Separate Full Table per Datasource */}
      {visibleModes.map(m => {
        const lane = lanes[m];
        const meta = MODES_CONFIG.find(x => x.id === m);
        const isPaused = lane ? lane.isPaused : true;
        return (
          <StreamTable
            key={m}
            records={lane?.records || []}
            onSelectRecord={onSelectRecord}
            compact={false}
            title={meta?.name || m.toUpperCase()}
            subtitleBadge={m}
            headerActions={
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <button
                  type="button"
                  className={`bw-btn bw-btn-sm ${isPaused ? 'bw-btn-solid' : ''}`}
                  onClick={() => multiLaneService.toggleLane(m)}
                  style={{ fontSize: '0.675rem', padding: '0.2rem 0.55rem', fontWeight: 700 }}
                >
                  {isPaused ? <Play size={11} fill="currentColor" /> : <Pause size={11} fill="currentColor" />}
                  <span>{isPaused ? 'Start' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  className="bw-btn bw-btn-sm"
                  onClick={() => multiLaneService.stepLane(m)}
                  style={{ fontSize: '0.675rem', padding: '0.2rem 0.45rem' }}
                  title="Generate 1 record"
                >
                  <StepForward size={11} />
                  <span>Step</span>
                </button>
              </div>
            }
          />
        );
      })}
    </div>
  );
};

export default StreamTable;
