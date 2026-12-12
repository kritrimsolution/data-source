import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, 
  Copy, 
  Check, 
  Zap, 
  Code2, 
  Play, 
  Square, 
  Globe, 
  Radio, 
  Layers, 
  ShieldCheck,
  Share2
} from 'lucide-react';
import type { StreamModeId } from '../types';
import { MODES_CONFIG } from '../services/streamService';

interface ExternalStreamModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMode: StreamModeId;
  currentModes?: StreamModeId[];
}

type StreamProtocol = 'sse' | 'ws' | 'rest';
type CodeLanguage = 'js' | 'react' | 'python' | 'curl';

export const ExternalStreamModal: React.FC<ExternalStreamModalProps> = ({
  isOpen,
  onClose,
  currentMode,
  currentModes
}) => {
  const [selectedModes, setSelectedModes] = useState<StreamModeId[]>(
    currentModes && currentModes.length > 0 ? currentModes : [currentMode]
  );
  const [protocol, setProtocol] = useState<StreamProtocol>('sse');
  const [interval, setInterval] = useState<number>(1.0);
  const [copied, setCopied] = useState<boolean>(false);
  const [codeLang, setCodeLang] = useState<CodeLanguage>('js');
  const [customHost, setCustomHost] = useState<string>('');
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [testFrames, setTestFrames] = useState<any[]>([]);
  const [testCount, setTestCount] = useState<number>(0);
  const eventSourceRef = useRef<EventSource | null>(null);
  const webSocketRef = useRef<WebSocket | null>(null);

  // Sync mode if changed externally
  useEffect(() => {
    if (isOpen) {
      setSelectedModes(currentModes && currentModes.length > 0 ? currentModes : [currentMode]);
    }
  }, [isOpen, currentMode, currentModes]);

  // Cleanup testing streams on modal close
  useEffect(() => {
    if (!isOpen) {
      stopTesting();
    }
  }, [isOpen]);

  // Compute base host & protocol
  const hostInfo = useMemo(() => {
    if (typeof window === 'undefined') {
      return { httpBase: 'http://localhost:8000', wsBase: 'ws://localhost:8000' };
    }

    if (customHost.trim()) {
      const clean = customHost.trim().replace(/^https?:\/\//, '').replace(/^wss?:\/\//, '').replace(/\/$/, '');
      const isHttps = customHost.startsWith('https://') || customHost.startsWith('wss://') || !clean.includes('localhost');
      return {
        httpBase: `${isHttps ? 'https' : 'http'}://${clean}`,
        wsBase: `${isHttps ? 'wss' : 'ws'}://${clean}`
      };
    }

    const isHttps = window.location.protocol === 'https:';
    // If running in dev server (port 5173), point to backend port 8000
    const host = window.location.port === '5173'
      ? `${window.location.hostname}:8000`
      : window.location.host;

    return {
      httpBase: `${isHttps ? 'https' : 'http'}://${host}`,
      wsBase: `${isHttps ? 'wss' : 'ws'}://${host}`
    };
  }, [customHost]);

  const joinedModes = selectedModes.filter(m => m !== 'custom').join(',') || 'market';
  const isMulti = selectedModes.length > 1;
  const selectedModeLabel = joinedModes;

  // Compute final generated URL
  const generatedUrl = useMemo(() => {
    const modeQuery = isMulti ? `modes=${joinedModes}` : `mode=${joinedModes}`;
    if (protocol === 'sse') {
      return `${hostInfo.httpBase}/api/stream/sse?${modeQuery}&interval=${interval}`;
    } else if (protocol === 'ws') {
      return `${hostInfo.wsBase}/ws/feed?${modeQuery}&interval=${interval}`;
    } else {
      return `${hostInfo.httpBase}/api/mock/${joinedModes}?count=10`;
    }
  }, [protocol, joinedModes, isMulti, interval, hostInfo]);

  const toggleMode = (id: StreamModeId) => {
    stopTesting();
    setSelectedModes(prev => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter(m => m !== id) : prev;
      }
      return [...prev, id];
    });
  };

  // Handle Copy to Clipboard
  const handleCopy = () => {
    navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  // Test live connection directly inside modal
  const startTesting = async () => {
    stopTesting();
    setTestFrames([]);
    setTestCount(0);
    setIsTesting(true);

    if (protocol === 'rest') {
      try {
        const res = await fetch(generatedUrl);
        const data = await res.json();
        const list = Array.isArray(data.records) ? data.records : [data];
        setTestFrames(list.slice(0, 15));
        setTestCount(list.length);
      } catch (e) {
        console.error('Failed to test REST MockAPI:', e);
      }
      setIsTesting(false);
    } else if (protocol === 'sse') {
      const es = new EventSource(generatedUrl);
      eventSourceRef.current = es;

      es.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          setTestFrames(prev => [parsed, ...prev.slice(0, 15)]);
          setTestCount(c => c + 1);
        } catch (e) {
          console.error('Failed to parse SSE test event:', e);
        }
      };

      es.onerror = () => {
        console.warn('SSE stream error or disconnected');
      };
    } else if (protocol === 'ws') {
      const ws = new WebSocket(generatedUrl);
      webSocketRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          const data = parsed.data || parsed;
          setTestFrames(prev => [data, ...prev.slice(0, 15)]);
          setTestCount(c => c + 1);
        } catch (e) {
          console.error('Failed to parse WS test event:', e);
        }
      };

      ws.onerror = () => {
        console.warn('WebSocket stream error');
      };
    }
  };

  const stopTesting = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (webSocketRef.current) {
      webSocketRef.current.close();
      webSocketRef.current = null;
    }
    setIsTesting(false);
  };

  // Code snippets generator
  const codeSnippet = useMemo(() => {
    if (codeLang === 'js') {
      if (protocol === 'sse') {
        return `// 🚀 Paste this into your other website's JavaScript / <script> tag:
const eventSource = new EventSource("${generatedUrl}");

eventSource.onmessage = (event) => {
  const record = JSON.parse(event.data);
  console.log("Real-time data received:", record);

  // 👉 Perform your tasks here:
  // e.g., update UI, trigger anomaly alerts, plot chart, or pass to AI model!
};

eventSource.onerror = (err) => {
  console.error("Stream connection error:", err);
};

// To stop the stream anytime:
// eventSource.close();`;
      } else if (protocol === 'ws') {
        return `// 🚀 Paste this into your other website's JavaScript:
const socket = new WebSocket("${generatedUrl}");

socket.onopen = () => {
  console.log("Connected to Real-Time Data Stream via WebSocket");
};

socket.onmessage = (event) => {
  const payload = JSON.parse(event.data);
  const record = payload.data || payload;
  console.log("Live stream record:", record);

  // 👉 Perform your task here!
};

socket.onerror = (error) => {
  console.error("WebSocket error:", error);
};`;
      } else {
        return `// 🚀 Fetch snapshot data from your other website:
async function loadRealTimeSnapshot() {
  const res = await fetch("${generatedUrl}");
  const data = await res.json();
  console.log("Loaded snapshot:", data.records);
  // 👉 Perform task on data.records
}
loadRealTimeSnapshot();`;
      }
    }

    if (codeLang === 'react') {
      return `// 🚀 React Component for your other website:
import React, { useEffect, useState } from 'react';

export function LiveDataSourceWidget() {
  const [latestRecord, setLatestRecord] = useState(null);
  const [recordCount, setRecordCount] = useState(0);

  useEffect(() => {
    const es = new EventSource("${generatedUrl}");

    es.onmessage = (e) => {
      const record = JSON.parse(e.data);
      setLatestRecord(record);
      setRecordCount(c => c + 1);

      // 👉 Perform task or analysis here
    };

    es.onerror = (err) => console.error("Stream error:", err);

    return () => es.close(); // Clean up on unmount
  }, []);

  return (
    <div style={{ padding: '1rem', border: '1px solid #333', borderRadius: 8 }}>
      <h3>Live Data Source (${selectedModeLabel.toUpperCase()})</h3>
      <p>Records Received: <strong>{recordCount}</strong></p>
      <pre>{JSON.stringify(latestRecord, null, 2)}</pre>
    </div>
  );
}`;
    }

    if (codeLang === 'python') {
      if (protocol === 'sse') {
        return `# 🚀 Python client using httpx or requests:
import httpx
import json

url = "${generatedUrl}"

print("Connecting to live stream...")
with httpx.stream("GET", url, timeout=None) as response:
    for line in response.iter_lines():
        if line.startswith("data: "):
            record = json.loads(line[6:])
            print("Received record:", record)
            # 👉 Perform processing, anomaly detection, or save to DB!`;
      } else {
        return `# 🚀 Python client using websockets:
import asyncio
import websockets
import json

async def stream():
    url = "${generatedUrl}"
    async with websockets.connect(url) as ws:
        print("Connected to WebSocket feed!")
        while True:
            msg = await ws.recv()
            payload = json.loads(msg)
            print("Received:", payload.get("data", payload))

asyncio.run(stream())`;
      }
    }

    // cURL
    if (protocol === 'sse') {
      return `# 🚀 Stream real-time events directly in terminal:
curl -N "${generatedUrl}"`;
    } else {
      return `curl -s "${generatedUrl}"`;
    }
  }, [codeLang, protocol, generatedUrl, selectedModeLabel]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div 
        className="modal-content bw-card" 
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 880,
          width: '94vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden'
        }}
      >
        {/* Modal Header */}
        <div style={{
          padding: '1.15rem 1.5rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--bg-surface)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: 32,
              height: 32,
              backgroundColor: 'var(--accent-solid)',
              color: 'var(--accent-inverted)',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Share2 size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                Connect to External Website
                <span className="bw-badge bw-badge-outline" style={{ fontSize: '0.65rem' }}>REAL-TIME FEED</span>
              </h2>
              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Paste this stream URL into any other website to consume live telemetry and execute tasks in real time.
              </p>
            </div>
          </div>
          <button 
            className="bw-btn bw-btn-icon" 
            onClick={onClose}
            title="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{
          padding: '1.25rem 1.5rem',
          overflowY: 'auto',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem'
        }}>

          {/* Configuration Grid: Mode + Protocol + Speed */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1rem',
            backgroundColor: 'var(--bg-card)',
            padding: '1rem',
            borderRadius: 8,
            border: '1px solid var(--border-subtle)'
          }}>
            {/* 1. Data Source Selection (Single or Multiple) */}
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '0.4rem' }}>
                1. Select 1 or Multiple Data Sources ({selectedModes.length} selected):
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {MODES_CONFIG.map(m => {
                  const active = selectedModes.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleMode(m.id)}
                      className={`bw-btn bw-btn-sm ${active ? 'bw-btn-solid' : ''}`}
                      style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
                    >
                      <span>{active ? '✓' : '+'}</span>
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Protocol Selection */}
            <div>
              <label style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '0.4rem' }}>
                2. Streaming Protocol:
              </label>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  className={`bw-btn bw-btn-sm ${protocol === 'sse' ? 'bw-btn-solid' : ''}`}
                  onClick={() => { setProtocol('sse'); stopTesting(); }}
                  style={{ flex: 1, fontSize: '0.75rem', justifyContent: 'center' }}
                  title="Server-Sent Events: Recommended for browser web apps"
                >
                  <Zap size={12} />
                  <span>SSE (Web)</span>
                </button>
                <button
                  type="button"
                  className={`bw-btn bw-btn-sm ${protocol === 'ws' ? 'bw-btn-solid' : ''}`}
                  onClick={() => { setProtocol('ws'); stopTesting(); }}
                  style={{ flex: 1, fontSize: '0.75rem', justifyContent: 'center' }}
                  title="WebSocket: Full-duplex streaming"
                >
                  <Radio size={12} />
                  <span>WebSocket</span>
                </button>
                <button
                  type="button"
                  className={`bw-btn bw-btn-sm ${protocol === 'rest' ? 'bw-btn-solid' : ''}`}
                  onClick={() => { setProtocol('rest'); stopTesting(); }}
                  style={{ flex: 1, fontSize: '0.75rem', justifyContent: 'center' }}
                  title="REST API: Snapshot polling"
                >
                  <Layers size={12} />
                  <span>REST</span>
                </button>
              </div>
            </div>

            {/* 3. Interval / Speed Selection */}
            <div>
              <label style={{ fontSize: '0.725rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '0.4rem' }}>
                3. Stream Interval:
              </label>
              <div style={{ display: 'flex', gap: '0.25rem' }}>
                {[
                  { label: '50ms', val: 0.05 },
                  { label: '250ms', val: 0.25 },
                  { label: '500ms', val: 0.5 },
                  { label: '1.0s', val: 1.0 },
                  { label: '2.0s', val: 2.0 },
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    className={`tab-btn ${Math.abs(interval - item.val) < 0.01 ? 'active' : ''}`}
                    onClick={() => { setInterval(item.val); stopTesting(); }}
                    style={{ flex: 1, padding: '0.35rem 0.2rem', fontSize: '0.7rem' }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Primary Generated URL Display Box */}
          <div style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Globe size={14} />
                YOUR REAL-TIME STREAM URL (PASTE THIS):
              </span>
              <span className="bw-badge bw-badge-outline" style={{ fontSize: '0.65rem' }}>
                CORS: ENABLED (ANY ORIGIN ALLOWED)
              </span>
            </div>

            {/* URL Input Bar & Copy Button */}
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{
                flex: 1,
                padding: '0.65rem 0.85rem',
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 6,
                fontSize: '0.825rem',
                color: 'var(--text-primary)',
                fontFamily: 'monospace',
                overflowX: 'auto',
                whiteSpace: 'nowrap'
              }}>
                {generatedUrl}
              </div>

              <button
                type="button"
                className={`bw-btn ${copied ? 'bw-btn-outline' : 'bw-btn-solid'}`}
                onClick={handleCopy}
                style={{
                  padding: '0.65rem 1.25rem',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap'
                }}
              >
                {copied ? <Check size={15} color="var(--status-nominal)" /> : <Copy size={15} />}
                <span>{copied ? 'COPIED!' : 'COPY URL'}</span>
              </button>

              <button
                type="button"
                className={`bw-btn ${isTesting ? 'bw-btn-danger' : 'bw-btn-outline'}`}
                onClick={isTesting ? stopTesting : startTesting}
                style={{
                  padding: '0.65rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap'
                }}
                title="Test this URL right here to see live packets before pasting"
              >
                {isTesting ? <Square size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                <span>{isTesting ? 'STOP TEST' : 'TEST URL'}</span>
              </button>
            </div>

            {/* Host Override Option for local-to-cloud testing */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Deployed Domain Override (Optional):</span>
              <input 
                type="text"
                placeholder="e.g. data-source.onrender.com or abc.ngrok.io"
                value={customHost}
                onChange={(e) => setCustomHost(e.target.value)}
                style={{
                  flex: 1,
                  padding: '0.2rem 0.5rem',
                  fontSize: '0.725rem',
                  backgroundColor: 'transparent',
                  border: '1px dashed var(--border-subtle)',
                  borderRadius: 4,
                  color: 'var(--text-secondary)',
                  outline: 'none'
                }}
              />
              {customHost && (
                <button 
                  className="bw-btn bw-btn-sm" 
                  onClick={() => setCustomHost('')}
                  style={{ fontSize: '0.65rem', padding: '0.15rem 0.4rem' }}
                >
                  Reset to Current
                </button>
              )}
            </div>

            {selectedModes.length > 1 && (
              <div style={{ marginTop: 6, paddingTop: 8, borderTop: '1px dashed var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span style={{ fontSize: '0.675rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  SEPARATE PER-DATASOURCE URLS:
                </span>
                {selectedModes.map(m => {
                  const singleUrl = protocol === 'sse'
                    ? `${hostInfo.httpBase}/api/stream/sse?mode=${m}&interval=${interval}`
                    : protocol === 'ws'
                    ? `${hostInfo.wsBase}/ws/feed?mode=${m}&interval=${interval}`
                    : `${hostInfo.httpBase}/api/mock/${m}?count=10`;
                  return (
                    <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="bw-badge bw-badge-outline mono" style={{ minWidth: 130, justifyContent: 'center', fontSize: '0.625rem' }}>{m}</span>
                      <input
                        type="text"
                        readOnly
                        value={singleUrl}
                        className="mono"
                        onClick={(e) => (e.target as HTMLInputElement).select()}
                        style={{ flex: 1, padding: '0.25rem 0.5rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 4, color: 'var(--text-secondary)', fontSize: '0.7rem' }}
                      />
                      <button
                        type="button"
                        className="bw-btn bw-btn-sm"
                        onClick={() => {
                          navigator.clipboard.writeText(singleUrl);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1800);
                        }}
                        style={{ fontSize: '0.65rem', padding: '0.2rem 0.5rem' }}
                      >
                        <Copy size={11} />
                        <span>Copy</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live In-Modal Test Stream Terminal (shows if testing is active or has frames) */}
          {isTesting && (
            <div style={{
              backgroundColor: '#0a0a0a',
              border: '1px solid var(--border-strong)',
              borderRadius: 8,
              padding: '0.75rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span className="live-dot" />
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>
                    LIVE TEST VERIFICATION ACTIVE
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#888' }}>
                    ({testCount} records received directly from URL)
                  </span>
                </div>
                <button 
                  className="bw-btn bw-btn-sm" 
                  onClick={stopTesting}
                  style={{ fontSize: '0.65rem', padding: '0.2rem 0.5rem' }}
                >
                  Stop Test
                </button>
              </div>

              <div style={{
                maxHeight: 130,
                overflowY: 'auto',
                fontFamily: 'monospace',
                fontSize: '0.7rem',
                lineHeight: 1.4,
                color: '#4ade80',
                backgroundColor: '#111',
                padding: '0.5rem 0.75rem',
                borderRadius: 4
              }}>
                {testFrames.length === 0 ? (
                  <div style={{ color: '#888' }}>Connecting to {generatedUrl}...</div>
                ) : (
                  testFrames.map((frame, idx) => (
                    <div key={idx} style={{ marginBottom: 4, borderBottom: '1px solid #222', paddingBottom: 2 }}>
                      <span style={{ color: '#aaa' }}>[{new Date().toLocaleTimeString()}]</span>{' '}
                      {JSON.stringify(frame)}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Ready-to-use Code Integration Snippets */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Code2 size={14} />
                HOW TO USE IN YOUR OTHER WEBSITE:
              </span>

              {/* Language Selector */}
              <div className="tab-group">
                {[
                  { id: 'js', label: 'JavaScript / HTML' },
                  { id: 'react', label: 'React Hook' },
                  { id: 'python', label: 'Python' },
                  { id: 'curl', label: 'cURL' }
                ].map(item => (
                  <button
                    key={item.id}
                    className={`tab-btn ${codeLang === item.id ? 'active' : ''}`}
                    onClick={() => setCodeLang(item.id as CodeLanguage)}
                    style={{ fontSize: '0.7rem', padding: '0.25rem 0.6rem' }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Code Block Container */}
            <div style={{
              position: 'relative',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              overflow: 'hidden'
            }}>
              <pre style={{
                margin: 0,
                padding: '1rem',
                fontFamily: 'monospace',
                fontSize: '0.75rem',
                lineHeight: 1.5,
                color: 'var(--text-primary)',
                overflowX: 'auto',
                whiteSpace: 'pre'
              }}>
                {codeSnippet}
              </pre>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(codeSnippet);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="bw-btn bw-btn-sm"
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  fontSize: '0.65rem',
                  padding: '0.25rem 0.6rem',
                  backgroundColor: 'var(--bg-card)'
                }}
              >
                <Copy size={11} />
                <span>Copy Code</span>
              </button>
            </div>
          </div>

          {/* Quick Deployment Tips Banner */}
          <div style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 6,
            padding: '0.75rem 1rem',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.65rem'
          }}>
            <ShieldCheck size={16} style={{ color: 'var(--status-nominal)', flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: '0.725rem', lineHeight: 1.4, color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Zero-Configuration Deployment Ready:</strong>{' '}
              When you deploy to <strong>Render</strong>, <strong>Railway</strong>, or <strong>Fly.io</strong>, 
              both this web UI and the streaming API are served together on standard HTTPS/WSS. 
              Any external website can fetch data across domains without CORS blockers!
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div style={{
          padding: '0.85rem 1.5rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--bg-surface)'
        }}>
          <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Protocol: <strong>{protocol.toUpperCase()}</strong> | Modes: <strong>{selectedModeLabel}</strong> | Interval: <strong>{interval}s</strong>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="bw-btn" onClick={onClose} style={{ fontSize: '0.8rem' }}>
              Close
            </button>
            <button className="bw-btn bw-btn-solid" onClick={handleCopy} style={{ fontSize: '0.8rem' }}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copied to Clipboard' : 'Copy Stream URL'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
