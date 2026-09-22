import React, { useState, useRef, useEffect } from 'react';
import { Terminal, Copy, Trash2, ArrowDown, Check } from 'lucide-react';
import type { StreamRecord } from '../types';

interface TerminalLogsProps {
  records: StreamRecord[];
  onClear: () => void;
}

export const TerminalLogs: React.FC<TerminalLogsProps> = ({ records, onClear }) => {
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [records, autoScroll]);

  const handleCopyAll = () => {
    const raw = records.map(r => JSON.stringify(r)).join('\n');
    navigator.clipboard.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div className="bw-card-header" style={{ marginBottom: 0 }}>
        <div className="bw-card-title">
          <Terminal size={15} />
          <span>RAW WEBSOCKET STREAM TERMINAL // NDJSON</span>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            [TAIL -F STREAM BUFFER]
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            className={`bw-btn bw-btn-sm ${autoScroll ? 'bw-btn-solid' : ''}`}
            onClick={() => setAutoScroll(!autoScroll)}
            style={{ fontSize: '0.7rem' }}
          >
            <ArrowDown size={12} />
            <span>AUTOSCROLL: {autoScroll ? 'ON' : 'OFF'}</span>
          </button>

          <button className="bw-btn bw-btn-sm" onClick={handleCopyAll} title="Copy all logs">
            {copied ? <Check size={12} /> : <Copy size={12} />}
            <span>COPY ALL</span>
          </button>

          <button className="bw-btn bw-btn-sm" onClick={onClear} title="Clear terminal">
            <Trash2 size={12} />
            <span>CLEAR</span>
          </button>
        </div>
      </div>

      {/* Terminal Viewport */}
      <div style={{
        backgroundColor: '#000000',
        color: '#f4f4f5',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.75rem',
        padding: '0.85rem 1rem',
        borderRadius: 6,
        border: '1px solid var(--border-muted)',
        maxHeight: 500,
        overflowY: 'auto',
        lineHeight: 1.6
      }}>
        {records.length === 0 ? (
          <div style={{ color: '#71717a' }}>$ stream_connector --listen [No incoming frames yet...]</div>
        ) : (
          records.map((r, idx) => (
            <div key={idx} style={{ marginBottom: 4, display: 'flex', gap: 8 }}>
              <span style={{ color: '#52525b', userSelect: 'none' }}>
                [{new Date((r._timestamp || 0) * 1000).toISOString().split('T')[1].replace('Z', '')}]
              </span>
              <span style={{ color: r._anomaly_injected ? '#f87171' : '#e4e4e7', wordBreak: 'break-all' }}>
                {JSON.stringify(r)}
              </span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
