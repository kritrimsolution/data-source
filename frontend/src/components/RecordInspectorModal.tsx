import React, { useState, useEffect } from 'react';
import { X, Copy, Check, AlertTriangle, Layers, Clock, Hash } from 'lucide-react';
import type { StreamRecord } from '../types';

interface RecordInspectorModalProps {
  record: StreamRecord | null;
  onClose: () => void;
}

export const RecordInspectorModal: React.FC<RecordInspectorModalProps> = ({ record, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!record) return null;

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(record, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleCopyField = (key: string, val: any) => {
    navigator.clipboard.writeText(String(val));
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1200);
  };

  const isAnomaly = !!record._anomaly_injected || record.status === 'CRITICAL' || record.threat_level === 'CRITICAL';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div style={{
          padding: '1rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--bg-card)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Layers size={16} />
            <span style={{ fontWeight: 700, fontSize: '0.9rem', letterSpacing: '0.04em' }}>
              RECORD DEEP INSPECTOR
            </span>
            <span className="mono bw-badge bw-badge-outline">
              ID #{record._record_id || 'N/A'}
            </span>
            {isAnomaly && (
              <span className="bw-badge bw-badge-danger">
                ⚡ ANOMALY: {record._anomaly_injected || record.threat_type || 'ALERT'}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button className="bw-btn bw-btn-sm" onClick={handleCopyJson}>
              {copied ? <Check size={12} /> : <Copy size={12} />}
              <span>COPY JSON</span>
            </button>
            <button className="bw-btn bw-btn-icon" onClick={onClose}>
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '1.25rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Metadata Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.5rem',
            backgroundColor: 'var(--bg-input)',
            padding: '0.6rem 0.85rem',
            borderRadius: 6,
            border: '1px solid var(--border-subtle)',
            fontSize: '0.75rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={13} style={{ color: 'var(--text-muted)' }} />
              <span style={{ color: 'var(--text-muted)' }}>TIMESTAMP:</span>
              <span className="mono" style={{ fontWeight: 600 }}>
                {record._timestamp ? new Date(record._timestamp * 1000).toISOString() : 'N/A'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Hash size={13} style={{ color: 'var(--text-muted)' }} />
              <span style={{ color: 'var(--text-muted)' }}>TICK:</span>
              <span className="mono" style={{ fontWeight: 600 }}>
                {record.tick || record._record_id || 0}
              </span>
            </div>
          </div>

          {/* Anomaly Diagnosis Box */}
          {isAnomaly && (
            <div style={{
              backgroundColor: 'var(--danger-bg)',
              border: '1px solid var(--danger-border)',
              padding: '0.75rem 1rem',
              borderRadius: 6,
              color: 'var(--danger-text)',
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem'
            }}>
              <AlertTriangle size={18} />
              <div>
                <div style={{ fontWeight: 700 }}>ANOMALOUS EVENT DETECTED</div>
                <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>
                  This frame triggered an outlier threshold: <strong>{record._anomaly_injected || record.threat_type || 'Value deviation'}</strong>.
                </div>
              </div>
            </div>
          )}

          {/* Key-Value Breakdown Table */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
              PARSED ATTRIBUTES ({Object.keys(record).length} FIELDS)
            </div>
            <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 6, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <tbody>
                  {Object.entries(record).map(([key, val]) => (
                    <tr key={key} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td className="mono" style={{ padding: '0.4rem 0.75rem', width: '35%', fontWeight: 700, color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface)' }}>
                        {key}
                      </td>
                      <td className="mono" style={{ padding: '0.4rem 0.75rem', color: 'var(--text-primary)' }}>
                        {val === null ? <span style={{ color: 'var(--text-muted)' }}>null</span> : typeof val === 'object' ? JSON.stringify(val) : String(val)}
                      </td>
                      <td style={{ padding: '0.4rem 0.75rem', width: 40, textAlign: 'right' }}>
                        <button
                          className="bw-btn bw-btn-icon"
                          style={{ padding: 3 }}
                          onClick={() => handleCopyField(key, val)}
                          title={`Copy ${key} value`}
                        >
                          {copiedKey === key ? <Check size={11} /> : <Copy size={11} />}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Formatted JSON Raw Code Block */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
              FORMATTED JSON PAYLOAD
            </div>
            <pre className="mono" style={{
              backgroundColor: '#000000',
              color: '#f4f4f5',
              padding: '0.85rem',
              borderRadius: 6,
              border: '1px solid var(--border-muted)',
              fontSize: '0.75rem',
              maxHeight: 220,
              overflowY: 'auto'
            }}>
              {JSON.stringify(record, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
