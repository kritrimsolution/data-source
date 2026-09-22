import React, { useState } from 'react';
import { ShieldAlert, Zap, Search, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { AnomalyEvent, StreamRecord } from '../types';

interface AnomalyLogProps {
  anomalies: AnomalyEvent[];
  onSelectRecord: (record: StreamRecord) => void;
  onClear: () => void;
}

export const AnomalyLog: React.FC<AnomalyLogProps> = ({ anomalies, onSelectRecord, onClear }) => {
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = anomalies.filter(a => {
    if (filterSeverity !== 'ALL' && a.severity !== filterSeverity) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return a.type.toLowerCase().includes(q) || a.message.toLowerCase().includes(q) || a.mode.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {/* Header */}
      <div className="bw-card-header" style={{ marginBottom: 0 }}>
        <div className="bw-card-title">
          <ShieldAlert size={15} />
          <span>ANOMALY AUDIT & THREAT DETECTION LOG</span>
          <span className="mono bw-badge bw-badge-danger">
            {anomalies.length} DETECTED
          </span>
        </div>

        {/* Filter controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {/* Search Box */}
          <div style={{ position: 'relative', minWidth: 160 }}>
            <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter anomalies..."
              className="mono"
              style={{
                padding: '0.25rem 0.5rem 0.25rem 1.6rem',
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 4,
                color: 'var(--text-primary)',
                fontSize: '0.7rem',
                outline: 'none',
                width: '100%'
              }}
            />
          </div>

          {/* Severity Tabs */}
          <div className="tab-group">
            {['ALL', 'CRITICAL', 'WARNING', 'ANOMALY'].map(sev => (
              <button
                key={sev}
                className={`tab-btn ${filterSeverity === sev ? 'active' : ''}`}
                style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem' }}
                onClick={() => setFilterSeverity(sev)}
              >
                {sev}
              </button>
            ))}
          </div>

          <button className="bw-btn bw-btn-sm" onClick={onClear}>
            CLEAR LOG
          </button>
        </div>
      </div>

      {/* Anomaly Stream List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: 520, overflowY: 'auto' }}>
        {filtered.length === 0 ? (
          <div style={{
            textAlign: 'center',
            padding: '3rem 1rem',
            color: 'var(--text-muted)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8
          }}>
            <CheckCircle2 size={32} style={{ color: 'var(--text-secondary)', opacity: 0.6 }} />
            <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)' }}>NO ANOMALIES DETECTED</div>
            <div style={{ fontSize: '0.75rem' }}>The telemetry ingestion pipeline is operating within normal baseline limits.</div>
          </div>
        ) : (
          filtered.map((item) => {
            const isCritical = item.severity === 'CRITICAL';
            const timeStr = new Date(item.timestamp * 1000).toLocaleTimeString();
            const dateStr = new Date(item.timestamp * 1000).toLocaleDateString();

            return (
              <div
                key={item.id}
                onClick={() => onSelectRecord(item.record)}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: `1px solid ${isCritical ? 'var(--danger-border)' : 'var(--border-subtle)'}`,
                  borderRadius: 6,
                  padding: '0.75rem 1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  transition: 'border-color 0.15s ease, background-color 0.15s ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-surface)'}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{
                    width: 32,
                    height: 32,
                    borderRadius: 6,
                    backgroundColor: isCritical ? 'var(--danger-bg)' : 'var(--bg-badge)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: isCritical ? 'var(--danger-text)' : 'var(--text-primary)'
                  }}>
                    <Zap size={16} />
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 2 }}>
                      <span className="mono" style={{ fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase' }}>
                        {item.type.replace(/_/g, ' ')}
                      </span>
                      <span className={`bw-badge ${isCritical ? 'bw-badge-danger' : 'bw-badge-warning'}`}>
                        {item.severity}
                      </span>
                      <span className="bw-badge bw-badge-outline mono">
                        {item.mode.toUpperCase()}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {item.message}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div className="mono" style={{ textAlign: 'right', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    <div>{timeStr}</div>
                    <div>{dateStr}</div>
                  </div>
                  <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
