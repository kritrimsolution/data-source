import React, { useState } from 'react';
import { Copy, Check, Code2, Globe, Radio, ExternalLink, ChevronDown, ChevronUp, Send } from 'lucide-react';
import type { StreamModeId } from '../types';
import { getExternalStreamUrl } from '../services/streamService';

interface QuickFeedBarProps {
  mode: StreamModeId;
  modes?: StreamModeId[];
  interval: number;
  onOpenModal: () => void;
  onOpenOutgoingLab?: () => void;
}

export const QuickFeedBar: React.FC<QuickFeedBarProps> = ({ mode, modes, interval, onOpenModal, onOpenOutgoingLab }) => {
  const [protocol, setProtocol] = useState<'sse' | 'ws' | 'rest'>('sse');
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const activeModes = modes && modes.length > 0 ? modes : [mode];
  const streamUrl = getExternalStreamUrl(activeModes, protocol, interval);

  const handleCopy = () => {
    navigator.clipboard.writeText(streamUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const labelStr = activeModes.join(' + ').toUpperCase();

  const sampleSnippet = protocol === 'sse' 
    ? `// 1. Server-Sent Events (SSE) Stream (Native Browser JS):
const stream = new EventSource("${streamUrl}");

stream.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log("Real-time [${labelStr}] stream:", data._source_mode, data);
};`
    : protocol === 'ws'
    ? `// 2. WebSocket Live Feed:
const socket = new WebSocket("${streamUrl}");

socket.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  console.log("Real-time [${labelStr}] feed:", msg.mode, msg.data);
};`
    : `// 3. Standard MockAPI REST Endpoint (HTTP GET with fetch / axios):
async function getLatestData() {
  const res = await fetch("${streamUrl}");
  if (res.status === 429) {
    const retryAfter = res.headers.get("Retry-After");
    console.warn("Rate limited! Retry after:", retryAfter, "sec");
    return;
  }
  const data = await res.json();
  console.log("MockAPI records:", data.records || data);
}

// Fetch on demand, or poll every 2 seconds:
getLatestData();
setInterval(getLatestData, 2000);`;

  return (
    <div className="bw-card" style={{
      padding: '0.85rem 1.25rem',
      backgroundColor: 'var(--bg-card)',
      border: '1px solid var(--border-muted)',
      borderRadius: 8,
      boxShadow: 'var(--shadow-sm)',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.65rem'
    }}>
      {/* Top Row: Label, Protocol switch, and Action Buttons */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{
            width: 26,
            height: 26,
            borderRadius: 6,
            backgroundColor: 'var(--accent-solid)',
            color: 'var(--accent-inverted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: '0.75rem'
          }}>
            <Globe size={14} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, letterSpacing: '0.03em', textTransform: 'uppercase', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span>LIVE DATA SOURCE FEED URL</span>
              {activeModes.length > 1 && (
                <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>
                  {activeModes.length} SOURCES COMBINED
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              Paste this link into your other website to consume live <b>{labelStr}</b> JSON data
            </div>
          </div>
        </div>

        {/* Protocol Selector & Snippet Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div className="tab-group">
            <button
              className={`tab-btn ${protocol === 'sse' ? 'active' : ''}`}
              onClick={() => setProtocol('sse')}
              style={{ fontSize: '0.7rem', padding: '0.2rem 0.55rem' }}
              title="Server-Sent Events: Works natively in all browser JS without any library"
            >
              SSE Stream
            </button>
            <button
              className={`tab-btn ${protocol === 'ws' ? 'active' : ''}`}
              onClick={() => setProtocol('ws')}
              style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
              title="Full bidirectional WebSocket feed"
            >
              WebSocket
            </button>
            <button
              className={`tab-btn ${protocol === 'rest' ? 'active' : ''}`}
              onClick={() => setProtocol('rest')}
              style={{ fontSize: '0.7rem', padding: '0.2rem 0.55rem' }}
              title="MockAPI REST endpoint (Fetch on demand)"
            >
              REST MockAPI
            </button>
          </div>

          <button
            className="bw-btn bw-btn-sm"
            onClick={() => setShowCode(!showCode)}
            style={{ fontSize: '0.725rem', padding: '0.25rem 0.6rem', gap: 4 }}
          >
            <Code2 size={12} />
            <span>{showCode ? 'Hide Code' : 'View Code'}</span>
            {showCode ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
          </button>

          <button
            className="bw-btn bw-btn-sm"
            onClick={onOpenModal}
            style={{ fontSize: '0.725rem', padding: '0.25rem 0.6rem', gap: 4 }}
            title="Open Full Integration & Code Generator Modal"
          >
            <ExternalLink size={12} />
            <span>Full Guide</span>
          </button>

          {onOpenOutgoingLab && (
            <button
              className="bw-btn bw-btn-sm bw-btn-solid"
              onClick={onOpenOutgoingLab}
              style={{ fontSize: '0.725rem', padding: '0.25rem 0.65rem', gap: 4, fontWeight: 700 }}
              title="Open Outgoing Push & Rate-Limit / Throttle Testing Lab"
            >
              <Send size={11} />
              <span>Throttle &amp; Push Lab</span>
            </button>
          )}
        </div>
      </div>

      {/* Center URL Input & Instant Copy Button */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        backgroundColor: 'var(--bg-input)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 6,
        padding: '0.35rem 0.5rem 0.35rem 0.85rem'
      }}>
        <Radio size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
        <input
          type="text"
          readOnly
          value={streamUrl}
          className="mono"
          onClick={(e) => (e.target as HTMLInputElement).select()}
          style={{
            flex: 1,
            backgroundColor: 'transparent',
            border: 'none',
            outline: 'none',
            fontSize: '0.8rem',
            color: 'var(--text-primary)',
            fontWeight: 600,
            cursor: 'text'
          }}
        />

        <button
          className={`bw-btn bw-btn-sm ${copied ? 'bw-btn-solid' : 'bw-btn-solid'}`}
          onClick={handleCopy}
          style={{
            padding: '0.35rem 0.95rem',
            fontSize: '0.75rem',
            fontWeight: 800,
            gap: '0.4rem',
            minWidth: 120
          }}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? 'COPIED!' : 'COPY LINK'}</span>
        </button>
      </div>

      {/* Expandable 3-Line Code Snippet */}
      {showCode && (
        <div style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 6,
          padding: '0.75rem 1rem',
          marginTop: 2
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>
              PASTE THIS CODE INTO YOUR OTHER WEBSITE:
            </span>
            <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>
              FORMAT: JSON (utf-8)
            </span>
          </div>
          <pre className="mono" style={{
            margin: 0,
            fontSize: '0.75rem',
            lineHeight: 1.45,
            color: 'var(--text-primary)',
            backgroundColor: 'var(--bg-input)',
            padding: '0.6rem 0.85rem',
            borderRadius: 4,
            overflowX: 'auto'
          }}>
            {sampleSnippet}
          </pre>
        </div>
      )}
    </div>
  );
};
export default QuickFeedBar;
