import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Send,
  Square,
  RotateCcw,
  Zap,
  Activity,
  Check,
  Copy,
  Layers,
  Sliders,
  Play,
  Globe,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import type {
  StreamModeId,
  OutgoingShaperConfig,
  OutboundPushConfig,
  OutboundStatus,
  OutboundPattern,
  OutboundJobsMap,
  ShaperMap,
} from '../types';
import {
  MODES_CONFIG,
  streamService,
  getExternalStreamUrl,
  getApiBaseUrl,
} from '../services/streamService';

interface OutgoingThrottleLabProps {
  activeModes: StreamModeId[];
  focusedMode?: StreamModeId | null;
  onApplyModesToDashboard: (modes: StreamModeId[]) => void;
  backendOnline: boolean;
}

const DEFAULT_SHAPER: OutgoingShaperConfig = {
  enabled: false,
  profile: 'normal',
  interval: 1.0,
  burst_size: 1,
  delay_ms: 0,
  jitter_ms: 0,
  rate_limit_rpm: 0,
  fail_rate_pct: 0,
};

function makeDefaultPushConfig(mode: StreamModeId): OutboundPushConfig {
  return {
    job_id: mode,
    target_url: `${getApiBaseUrl()}/api/test-sink?limit_rpm=30&delay_ms=40`,
    method: 'POST',
    modes: [mode],
    pattern: 'burst',
    rate_rps: 10,
    max_rps: 60,
    burst_size: 25,
    burst_interval_s: 2,
    concurrency: 10,
    batch_size: 1,
    total_requests: 80,
    duration_s: 30,
    timeout_s: 5,
    respect_retry_after: false,
    headers: {},
  };
}

// ─── Independent Push Card for 1 Datasource ──────────────────────────────────
interface PushJobCardProps {
  mode: StreamModeId;
  status: OutboundStatus | undefined;
  backendOnline: boolean;
  isHighlighted: boolean;
  onStatusUpdate: (jobId: string, st: OutboundStatus) => void;
}

const PushJobCard: React.FC<PushJobCardProps> = ({
  mode,
  status,
  backendOnline,
  isHighlighted,
  onStatusUpdate,
}) => {
  const [cfg, setCfg] = useState<OutboundPushConfig>(() => makeDefaultPushConfig(mode));
  const [headersText, setHeadersText] = useState<string>('{}');
  const [err, setErr] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState<boolean>(true);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  const meta = MODES_CONFIG.find(m => m.id === mode);

  const applyPreset = (preset: 'gentle' | 'burst' | 'ramp' | 'spike' | 'sink') => {
    if (preset === 'gentle') {
      setCfg(prev => ({ ...prev, pattern: 'steady', rate_rps: 2, concurrency: 2, total_requests: 40, duration_s: 25 }));
    } else if (preset === 'burst') {
      setCfg(prev => ({ ...prev, pattern: 'burst', burst_size: 30, burst_interval_s: 2, concurrency: 15, total_requests: 120, duration_s: 30 }));
    } else if (preset === 'ramp') {
      setCfg(prev => ({ ...prev, pattern: 'ramp', rate_rps: 5, max_rps: 80, concurrency: 20, total_requests: 300, duration_s: 20 }));
    } else if (preset === 'spike') {
      setCfg(prev => ({ ...prev, pattern: 'spike', rate_rps: 5, max_rps: 90, burst_interval_s: 3, concurrency: 25, total_requests: 250, duration_s: 25 }));
    } else {
      setCfg(prev => ({
        ...prev,
        target_url: `${getApiBaseUrl()}/api/test-sink?limit_rpm=30&delay_ms=40`,
        method: 'POST',
        pattern: 'burst',
        burst_size: 25,
        burst_interval_s: 1.5,
        concurrency: 10,
        total_requests: 75,
        duration_s: 20,
      }));
    }
  };

  const handleStart = async () => {
    setErr(null);
    let parsedHeaders: Record<string, string> = {};
    try {
      if (headersText.trim()) parsedHeaders = JSON.parse(headersText.trim());
    } catch {
      setErr('Custom Headers must be valid JSON.');
      return;
    }
    try {
      const res = await streamService.startOutbound({
        ...cfg,
        job_id: mode,
        modes: [mode],
        headers: parsedHeaders,
      });
      onStatusUpdate(mode, res.data);
    } catch (e: any) {
      setErr(e?.message || 'Failed to start');
    }
  };

  const handleStop = async () => {
    try {
      const res = await streamService.stopOutbound(mode);
      if (res.jobs?.[mode]) onStatusUpdate(mode, res.jobs[mode]);
    } catch (e: any) {
      setErr(e?.message || 'Failed to stop');
    }
  };

  const handleReset = async () => {
    try {
      const res = await streamService.resetOutbound(mode);
      if (res.jobs?.[mode]) onStatusUpdate(mode, res.jobs[mode]);
    } catch {
      // ignore
    }
  };

  const completed = status?.completed_count || 0;
  const pct2xx = completed > 0 ? (status!.status_2xx / completed) * 100 : 0;
  const pct429 = completed > 0 ? (status!.status_429 / completed) * 100 : 0;
  const pctErr = completed > 0 ? Math.max(0, 100 - pct2xx - pct429) : 0;

  return (
    <div
      className="bw-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        borderColor: isHighlighted ? 'var(--accent-solid)' : undefined,
        borderWidth: isHighlighted ? 2 : 1,
      }}
    >
      {/* Card Header */}
      <div className="bw-card-header" style={{ marginBottom: 0, flexWrap: 'wrap', gap: '0.5rem' }}>
        <div className="bw-card-title">
          {status?.running ? <span className="live-dot" /> : <Send size={14} />}
          <span>{meta?.name || mode.toUpperCase()}</span>
          <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>{mode}</span>
          <span className="bw-badge mono" style={{ fontSize: '0.625rem' }}>
            {(status?.stop_reason || 'idle').toUpperCase()}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
          <button type="button" className="bw-btn bw-btn-sm" style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }} onClick={() => applyPreset('gentle')}>Gentle</button>
          <button type="button" className="bw-btn bw-btn-sm" style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }} onClick={() => applyPreset('burst')}>Burst</button>
          <button type="button" className="bw-btn bw-btn-sm" style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }} onClick={() => applyPreset('ramp')}>Ramp</button>
          <button type="button" className="bw-btn bw-btn-sm" style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }} onClick={() => applyPreset('spike')}>Spike</button>
          <button type="button" className="bw-btn bw-btn-sm" style={{ fontSize: '0.65rem', padding: '0.18rem 0.45rem' }} onClick={() => applyPreset('sink')}>Test Sink</button>
        </div>
      </div>

      {/* Method & Target URL */}
      <div style={{ display: 'grid', gridTemplateColumns: '95px 1fr', gap: '0.5rem', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>METHOD</label>
          <select
            value={cfg.method}
            onChange={(e) => setCfg({ ...cfg, method: e.target.value as any })}
            className="mono"
            style={{ width: '100%', padding: '0.4rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }}
          >
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="PATCH">PATCH</option>
            <option value="GET">GET</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>
            TARGET URL FOR {mode.toUpperCase()}
          </label>
          <input
            type="text"
            value={cfg.target_url}
            onChange={(e) => setCfg({ ...cfg, target_url: e.target.value })}
            placeholder={`https://your-site.com/api/${mode}`}
            className="mono"
            style={{ width: '100%', padding: '0.4rem 0.65rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem', outline: 'none' }}
          />
        </div>
      </div>

      {/* Essential Controls Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.55rem' }}>
        <div>
          <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Traffic Pattern</label>
          <select
            value={cfg.pattern}
            onChange={(e) => setCfg({ ...cfg, pattern: e.target.value as OutboundPattern })}
            style={{ width: '100%', padding: '0.38rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }}
          >
            <option value="steady">Steady Rate</option>
            <option value="burst">Burst Spikes</option>
            <option value="ramp">Ramp-Up</option>
            <option value="spike">Spike Waves</option>
          </select>
        </div>

        {cfg.pattern !== 'burst' ? (
          <div>
            <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>
              {cfg.pattern === 'ramp' ? 'Start Req/Sec' : 'Requests / Sec'}
            </label>
            <input type="number" min={0.5} max={200} step={0.5} value={cfg.rate_rps} onChange={(e) => setCfg({ ...cfg, rate_rps: Number(e.target.value) || 1 })} className="mono" style={{ width: '100%', padding: '0.38rem 0.5rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
          </div>
        ) : (
          <div>
            <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Burst Size</label>
            <input type="number" min={1} max={200} value={cfg.burst_size} onChange={(e) => setCfg({ ...cfg, burst_size: Number(e.target.value) || 1 })} className="mono" style={{ width: '100%', padding: '0.38rem 0.5rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
          </div>
        )}

        {(cfg.pattern === 'ramp' || cfg.pattern === 'spike') && (
          <div>
            <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Peak Req/Sec</label>
            <input type="number" min={1} max={300} value={cfg.max_rps} onChange={(e) => setCfg({ ...cfg, max_rps: Number(e.target.value) || 10 })} className="mono" style={{ width: '100%', padding: '0.38rem 0.5rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
          </div>
        )}

        {(cfg.pattern === 'burst' || cfg.pattern === 'spike') && (
          <div>
            <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Repeat Every (s)</label>
            <input type="number" min={0.2} max={30} step={0.2} value={cfg.burst_interval_s} onChange={(e) => setCfg({ ...cfg, burst_interval_s: Number(e.target.value) || 1 })} className="mono" style={{ width: '100%', padding: '0.38rem 0.5rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
          </div>
        )}

        <div>
          <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Total Requests</label>
          <input type="number" min={0} max={10000} value={cfg.total_requests} onChange={(e) => setCfg({ ...cfg, total_requests: Math.max(0, Number(e.target.value) || 0) })} className="mono" style={{ width: '100%', padding: '0.38rem 0.5rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
        </div>
      </div>

      {/* Collapsible Advanced Options */}
      {showAdvanced && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: '0.5rem', padding: '0.6rem', backgroundColor: 'var(--bg-surface)', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
          <div>
            <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Concurrency</label>
            <input type="number" min={1} max={50} value={cfg.concurrency} onChange={(e) => setCfg({ ...cfg, concurrency: Number(e.target.value) || 1 })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.725rem' }} />
          </div>
          <div>
            <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Records / Request</label>
            <input type="number" min={1} max={100} value={cfg.batch_size} onChange={(e) => setCfg({ ...cfg, batch_size: Number(e.target.value) || 1 })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.725rem' }} />
          </div>
          <div>
            <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>Max Seconds</label>
            <input type="number" min={1} max={300} value={cfg.duration_s} onChange={(e) => setCfg({ ...cfg, duration_s: Number(e.target.value) || 10 })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.725rem' }} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginTop: 2 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.7rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <input type="checkbox" checked={cfg.respect_retry_after} onChange={(e) => setCfg({ ...cfg, respect_retry_after: e.target.checked })} />
              <span>Pause when 429 Retry-After received</span>
            </label>
            <input
              type="text"
              value={headersText}
              onChange={(e) => setHeadersText(e.target.value)}
              placeholder='Custom Headers JSON: {"Authorization": "..."}'
              className="mono"
              style={{ flex: 1, minWidth: 180, padding: '0.28rem 0.5rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 4, color: 'var(--text-primary)', fontSize: '0.7rem' }}
            />
          </div>
        </div>
      )}

      {/* Action Buttons Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border-subtle)' }}>
        <button type="button" className="bw-btn bw-btn-sm" onClick={() => setShowAdvanced(s => !s)} style={{ fontSize: '0.675rem' }}>
          {showAdvanced ? 'Hide Advanced' : 'Advanced Options'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <button type="button" className="bw-btn bw-btn-sm" onClick={handleReset} disabled={!!status?.running}>
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
          {status?.running ? (
            <button type="button" className="bw-btn bw-btn-sm" onClick={handleStop} style={{ backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger-text)', fontWeight: 800 }}>
              <Square size={11} fill="currentColor" />
              <span>Stop</span>
            </button>
          ) : (
            <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={handleStart} disabled={!backendOnline} style={{ fontWeight: 800 }}>
              <Play size={11} fill="currentColor" />
              <span>Start Push</span>
            </button>
          )}
        </div>
      </div>

      {err && (
        <div style={{ padding: '0.4rem 0.65rem', borderRadius: 5, backgroundColor: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', fontSize: '0.725rem' }}>
          {err}
        </div>
      )}

      {/* Compact Live Metrics Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '0.45rem' }} className="mono">
        <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 5, padding: '0.4rem 0.55rem' }}>
          <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>DONE</div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>{status?.completed_count || 0}/{status?.sent_count || 0}</div>
        </div>
        <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 5, padding: '0.4rem 0.55rem' }}>
          <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>2XX OK</div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>{status?.status_2xx || 0}</div>
        </div>
        <div style={{
          backgroundColor: (status?.status_429 || 0) > 0 ? 'var(--danger-bg)' : 'var(--bg-surface)',
          border: `1px solid ${(status?.status_429 || 0) > 0 ? 'var(--danger-border)' : 'var(--border-subtle)'}`,
          borderRadius: 5,
          padding: '0.4rem 0.55rem',
        }}>
          <div style={{ fontSize: '0.6rem', color: (status?.status_429 || 0) > 0 ? 'var(--danger-text)' : 'var(--text-muted)' }}>429 LIMIT</div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800, color: (status?.status_429 || 0) > 0 ? 'var(--danger-text)' : undefined }}>{status?.status_429 || 0}</div>
        </div>
        <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 5, padding: '0.4rem 0.55rem' }}>
          <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>RPS</div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>{status?.actual_rps || 0}/s</div>
        </div>
        <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 5, padding: '0.4rem 0.55rem' }}>
          <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>AVG LAT</div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>{status?.avg_latency_ms || 0}ms</div>
        </div>
      </div>

      {completed > 0 && (
        <div style={{ display: 'flex', height: 6, borderRadius: 4, overflow: 'hidden', backgroundColor: 'var(--bg-input)' }}>
          <div style={{ width: `${pct2xx}%`, backgroundColor: '#22c55e' }} />
          <div style={{ width: `${pct429}%`, backgroundColor: '#ef4444' }} />
          <div style={{ width: `${pctErr}%`, backgroundColor: '#f59e0b' }} />
        </div>
      )}

      {/* Collapsible Per-Source Recent Responses */}
      {status?.recent_logs && status.recent_logs.length > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              RECENT RESPONSES ({status.recent_logs.length})
            </span>
            <button type="button" className="bw-btn bw-btn-sm" style={{ fontSize: '0.625rem', padding: '0.1rem 0.4rem' }} onClick={() => setShowLogs(s => !s)}>
              {showLogs ? 'Hide' : 'Show'}
            </button>
          </div>
          {showLogs && (
            <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 5, maxHeight: 150, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.675rem', textAlign: 'left' }} className="mono">
                <tbody>
                  {status.recent_logs.slice(0, 20).map(log => {
                    const is429 = log.status_code === 429;
                    const is2xx = log.status_code >= 200 && log.status_code < 300;
                    return (
                      <tr key={log.seq} style={{ borderBottom: '1px solid var(--border-subtle)', backgroundColor: is429 ? 'var(--danger-bg)' : 'transparent' }}>
                        <td style={{ padding: '0.25rem 0.45rem', color: 'var(--text-muted)' }}>#{log.seq}</td>
                        <td style={{ padding: '0.25rem 0.45rem' }}>
                          <span className={`bw-badge ${is429 ? 'bw-badge-danger' : is2xx ? 'bw-badge-outline' : 'bw-badge-warning'}`} style={{ fontSize: '0.6rem', padding: '0.05rem 0.3rem' }}>
                            {log.status_code || 'ERR'}
                          </span>
                        </td>
                        <td style={{ padding: '0.25rem 0.45rem' }}>{log.latency_ms}ms</td>
                        <td style={{ padding: '0.25rem 0.45rem', color: 'var(--text-secondary)' }}>
                          {log.retry_after ? `Retry:${log.retry_after}s` : ''}
                        </td>
                        <td style={{ padding: '0.25rem 0.45rem', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                          {log.error || log.body_preview || 'OK'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─── Independent Pull / MockAPI Shaper Card for 1 Datasource ─────────────────
interface PullShaperCardProps {
  mode: StreamModeId;
  initialShaper: OutgoingShaperConfig;
  backendOnline: boolean;
  isHighlighted: boolean;
}

const PullShaperCard: React.FC<PullShaperCardProps> = ({
  mode,
  initialShaper,
  backendOnline,
  isHighlighted,
}) => {
  const [shaper, setShaper] = useState<OutgoingShaperConfig>(initialShaper);
  const [protocol, setProtocol] = useState<'rest' | 'sse' | 'ws'>('rest');
  const [restCount, setRestCount] = useState<number>(5);
  const [emitWhenPaused, setEmitWhenPaused] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [testing, setTesting] = useState<boolean>(false);
  const [testResults, setTestResults] = useState<{ id: number; status: number | string; latencyMs: number; retryAfter?: string | null; preview: string }[]>([]);

  const sseRef = useRef<EventSource | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const meta = MODES_CONFIG.find(m => m.id === mode);

  const stopTest = useCallback(() => {
    if (sseRef.current) {
      sseRef.current.close();
      sseRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setTesting(false);
  }, []);

  useEffect(() => {
    return () => stopTest();
  }, [stopTest]);

  const url = useMemo(() => {
    return getExternalStreamUrl(mode, protocol, shaper.interval, {
      count: restCount,
      burstSize: shaper.burst_size,
      delayMs: shaper.delay_ms,
      jitterMs: shaper.jitter_ms,
      rateLimitRpm: shaper.rate_limit_rpm,
      failRatePct: shaper.fail_rate_pct,
      synthetic: emitWhenPaused,
    });
  }, [mode, protocol, shaper, restCount, emitWhenPaused]);

  const applyProfile = async (profile: 'normal' | 'burst' | 'throttle' | 'ratelimit' | 'chaos') => {
    let next: OutgoingShaperConfig;
    if (profile === 'normal') {
      next = { enabled: false, profile: 'normal', interval: 1.0, burst_size: 1, delay_ms: 0, jitter_ms: 0, rate_limit_rpm: 0, fail_rate_pct: 0 };
    } else if (profile === 'burst') {
      next = { enabled: true, profile: 'burst', interval: 0.5, burst_size: 12, delay_ms: 0, jitter_ms: 0, rate_limit_rpm: 0, fail_rate_pct: 0 };
    } else if (profile === 'throttle') {
      next = { enabled: true, profile: 'throttle', interval: 0.5, burst_size: 1, delay_ms: 700, jitter_ms: 450, rate_limit_rpm: 0, fail_rate_pct: 0 };
    } else if (profile === 'ratelimit') {
      next = { enabled: true, profile: 'ratelimit', interval: 0.25, burst_size: 1, delay_ms: 40, jitter_ms: 20, rate_limit_rpm: 15, fail_rate_pct: 0 };
    } else {
      next = { enabled: true, profile: 'chaos', interval: 0.3, burst_size: 6, delay_ms: 250, jitter_ms: 350, rate_limit_rpm: 30, fail_rate_pct: 20 };
    }
    setShaper(next);
    if (backendOnline) {
      await streamService.updateShaper(next, mode).catch(() => {});
      setSavedMsg(`${profile.toUpperCase()} saved`);
      setTimeout(() => setSavedMsg(null), 1600);
    }
  };

  const saveShaper = async (patch?: Partial<OutgoingShaperConfig>) => {
    const next = { ...shaper, ...patch };
    setShaper(next);
    if (!backendOnline) return;
    await streamService.updateShaper(next, mode).catch(() => {});
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 1500);
  };

  const runTest = async () => {
    stopTest();
    setTestResults([]);
    setTesting(true);
    if (protocol === 'rest') {
      for (let i = 1; i <= 12; i++) {
        const t0 = performance.now();
        try {
          const res = await fetch(url);
          const lat = Math.round(performance.now() - t0);
          const retryAfter = res.headers.get('Retry-After');
          const txt = await res.text();
          setTestResults(prev => [{ id: i, status: res.status, latencyMs: lat, retryAfter, preview: txt.slice(0, 100) }, ...prev.slice(0, 19)]);
        } catch (err: any) {
          const lat = Math.round(performance.now() - t0);
          setTestResults(prev => [{ id: i, status: 'ERR', latencyMs: lat, preview: err?.message || 'Failed' }, ...prev.slice(0, 19)]);
        }
      }
      setTesting(false);
    } else if (protocol === 'sse') {
      let c = 0;
      const es = new EventSource(url);
      sseRef.current = es;
      es.onmessage = (ev) => {
        c += 1;
        setTestResults(prev => [{ id: c, status: 200, latencyMs: shaper.delay_ms, preview: ev.data.slice(0, 110) }, ...prev.slice(0, 19)]);
      };
      es.onerror = () => stopTest();
    } else {
      let c = 0;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      ws.onmessage = (ev) => {
        c += 1;
        setTestResults(prev => [{ id: c, status: 200, latencyMs: shaper.delay_ms, preview: String(ev.data).slice(0, 110) }, ...prev.slice(0, 19)]);
      };
      ws.onerror = () => stopTest();
    }
  };

  return (
    <div
      className="bw-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.8rem',
        borderColor: isHighlighted ? 'var(--accent-solid)' : undefined,
        borderWidth: isHighlighted ? 2 : 1,
      }}
    >
      <div className="bw-card-header" style={{ marginBottom: 0, flexWrap: 'wrap', gap: '0.45rem' }}>
        <div className="bw-card-title">
          <Sliders size={14} />
          <span>{meta?.name || mode.toUpperCase()}</span>
          <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>{mode}</span>
          {savedMsg && <span className="bw-badge mono" style={{ fontSize: '0.6rem' }}>{savedMsg}</span>}
        </div>
        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
          {(['normal', 'burst', 'throttle', 'ratelimit', 'chaos'] as const).map(p => (
            <button
              key={p}
              type="button"
              className={`bw-btn bw-btn-sm ${shaper.profile === p ? 'bw-btn-solid' : ''}`}
              style={{ fontSize: '0.625rem', padding: '0.15rem 0.42rem' }}
              onClick={() => applyProfile(p)}
            >
              {p === 'ratelimit' ? '429 Limit' : p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.5rem' }}>
        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>PROTOCOL</label>
          <div className="tab-group" style={{ width: '100%' }}>
            {(['rest', 'sse', 'ws'] as const).map(p => (
              <button key={p} type="button" className={`tab-btn ${protocol === p ? 'active' : ''}`} onClick={() => { setProtocol(p); stopTest(); }} style={{ flex: 1, justifyContent: 'center', fontSize: '0.65rem', padding: '0.22rem 0.25rem' }}>
                {p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>INTERVAL (S)</label>
          <input type="number" min={0.01} max={10} step={0.05} value={shaper.interval} onChange={(e) => setShaper({ ...shaper, interval: Math.max(0.01, Math.min(10, Number(e.target.value) || 0.1)) })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
        </div>

        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>BURST</label>
          <input type="number" min={1} max={100} value={shaper.burst_size} onChange={(e) => setShaper({ ...shaper, burst_size: Math.max(1, Number(e.target.value) || 1) })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
        </div>

        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>DELAY (MS)</label>
          <input type="number" min={0} max={10000} step={50} value={shaper.delay_ms} onChange={(e) => setShaper({ ...shaper, delay_ms: Math.max(0, Number(e.target.value) || 0) })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
        </div>

        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>JITTER (MS)</label>
          <input type="number" min={0} max={5000} step={50} value={shaper.jitter_ms} onChange={(e) => setShaper({ ...shaper, jitter_ms: Math.max(0, Number(e.target.value) || 0) })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
        </div>

        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>LIMIT (RPM)</label>
          <input type="number" min={0} max={10000} value={shaper.rate_limit_rpm} onChange={(e) => setShaper({ ...shaper, rate_limit_rpm: Math.max(0, Number(e.target.value) || 0) })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
        </div>

        <div>
          <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>FAIL 429 %</label>
          <input type="number" min={0} max={100} value={shaper.fail_rate_pct} onChange={(e) => setShaper({ ...shaper, fail_rate_pct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
        </div>

        {protocol === 'rest' && (
          <div>
            <label style={{ fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 3 }}>COUNT</label>
            <input type="number" min={1} max={200} value={restCount} onChange={(e) => setRestCount(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} className="mono" style={{ width: '100%', padding: '0.35rem 0.45rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.75rem' }} />
          </div>
        )}
      </div>

      {/* URL & Actions */}
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.675rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
        <input type="checkbox" checked={emitWhenPaused} onChange={(e) => setEmitWhenPaused(e.target.checked)} />
        <span>Emit fresh test records even when Dashboard lane is paused (recommended for throttle/429 tests)</span>
      </label>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
        <Globe size={13} style={{ color: 'var(--text-muted)' }} />
        <input
          type="text"
          readOnly
          value={url}
          onClick={(e) => (e.target as HTMLInputElement).select()}
          className="mono"
          style={{ flex: 1, minWidth: 180, padding: '0.35rem 0.55rem', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, color: 'var(--text-primary)', fontSize: '0.7rem' }}
        />
        <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={() => { navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>
          {copied ? <Check size={11} /> : <Copy size={11} />}
          <span>{copied ? 'COPIED' : 'COPY'}</span>
        </button>
        <button type="button" className="bw-btn bw-btn-sm" onClick={() => saveShaper({ enabled: true, profile: 'custom' })} disabled={!backendOnline}>
          <Check size={11} />
          <span>Save</span>
        </button>
        <button type="button" className="bw-btn bw-btn-sm" onClick={testing ? stopTest : runTest} disabled={!backendOnline}>
          {testing ? <Square size={11} fill="currentColor" /> : <Zap size={11} />}
          <span>{testing ? 'STOP' : protocol === 'rest' ? 'TEST 12x' : 'TEST'}</span>
        </button>
      </div>

      {testResults.length > 0 && (
        <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 5, maxHeight: 140, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.675rem', textAlign: 'left' }} className="mono">
            <tbody>
              {testResults.map(r => (
                <tr key={r.id} style={{ borderBottom: '1px solid var(--border-subtle)', backgroundColor: r.status === 429 ? 'var(--danger-bg)' : 'transparent' }}>
                  <td style={{ padding: '0.25rem 0.45rem' }}>#{r.id}</td>
                  <td style={{ padding: '0.25rem 0.45rem' }}>
                    <span className={`bw-badge ${r.status === 429 ? 'bw-badge-danger' : r.status === 200 ? 'bw-badge-outline' : 'bw-badge-warning'}`} style={{ fontSize: '0.6rem', padding: '0.05rem 0.3rem' }}>
                      {r.status}
                    </span>
                  </td>
                  <td style={{ padding: '0.25rem 0.45rem' }}>{r.latencyMs}ms</td>
                  <td style={{ padding: '0.25rem 0.45rem' }}>{r.retryAfter ? `Retry:${r.retryAfter}s` : ''}</td>
                  <td style={{ padding: '0.25rem 0.45rem', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                    {r.preview}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ─── Main Outgoing & Throttle Lab Component ──────────────────────────────────
export const OutgoingThrottleLab: React.FC<OutgoingThrottleLabProps> = ({
  activeModes,
  focusedMode = null,
  onApplyModesToDashboard,
  backendOnline,
}) => {
  const [labTab, setLabTab] = useState<'push' | 'pull'>('push');
  const [selectedModes, setSelectedModes] = useState<StreamModeId[]>(
    activeModes.length > 0 ? activeModes : ['shopify_orders', 'shopify_inventory']
  );
  const [jobs, setJobs] = useState<OutboundJobsMap>({});
  const [shapers, setShapers] = useState<ShaperMap>({ default: DEFAULT_SHAPER });

  useEffect(() => {
    if (focusedMode && !selectedModes.includes(focusedMode)) {
      setSelectedModes(prev => [...prev, focusedMode]);
    }
  }, [focusedMode, selectedModes]);

  useEffect(() => {
    const unsubOutbound = streamService.onOutboundStatus((incomingJobs) => {
      setJobs(prev => ({ ...prev, ...incomingJobs }));
    });
    const unsubShaper = streamService.onShaperChange((incomingShapers) => {
      setShapers(prev => ({ ...prev, ...incomingShapers }));
    });

    if (backendOnline) {
      streamService.fetchOutboundJobs().then(res => setJobs(res.jobs || {})).catch(() => {});
      streamService.fetchShaper().then(res => setShapers(res.shapers || { default: res.shaper })).catch(() => {});
    }

    return () => {
      unsubOutbound();
      unsubShaper();
    };
  }, [backendOnline]);

  const anyRunning = useMemo(() => Object.values(jobs).some(j => j?.running), [jobs]);

  useEffect(() => {
    if (!anyRunning) return;
    const timer = setInterval(() => {
      streamService.fetchOutboundJobs().then(res => setJobs(res.jobs || {})).catch(() => {});
    }, 600);
    return () => clearInterval(timer);
  }, [anyRunning]);

  const toggleMode = (id: StreamModeId) => {
    setSelectedModes(prev => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter(m => m !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const applyModeBundle = (bundle: StreamModeId[]) => {
    setSelectedModes(bundle);
    onApplyModesToDashboard(bundle);
  };

  const handleStopAllJobs = async () => {
    const res = await streamService.stopOutbound().catch(() => null);
    if (res?.jobs) setJobs(res.jobs);
  };

  const shopifyAndEcomModes = MODES_CONFIG.filter(m =>
    ['shopify_orders', 'shopify_inventory', 'shopify_checkouts', 'ecommerce'].includes(m.id)
  );
  const otherModes = MODES_CONFIG.filter(m =>
    !['shopify_orders', 'shopify_inventory', 'shopify_checkouts', 'ecommerce'].includes(m.id)
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* 1. Datasources Picker */}
      <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
        <div className="bw-card-header" style={{ marginBottom: 0, flexWrap: 'wrap', gap: '0.6rem' }}>
          <div className="bw-card-title">
            <Layers size={15} />
            <span>SELECTED DATASOURCES (EACH HANDLED SEPARATELY)</span>
            <span className="bw-badge bw-badge-outline mono">{selectedModes.length} CARDS</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button type="button" className="bw-btn bw-btn-sm" onClick={() => applyModeBundle(['shopify_orders', 'shopify_inventory', 'shopify_checkouts'])}>
              Shopify Stack (3)
            </button>
            <button type="button" className="bw-btn bw-btn-sm" onClick={() => applyModeBundle(['shopify_orders', 'shopify_inventory', 'shopify_checkouts', 'ecommerce'])}>
              All Commerce (4)
            </button>
            <button type="button" className="bw-btn bw-btn-sm bw-btn-solid" onClick={() => onApplyModesToDashboard(selectedModes)}>
              <Check size={12} />
              <span>Sync to Dashboard</span>
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)' }}>SHOPIFY &amp; E-COMMERCE:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {shopifyAndEcomModes.map(m => {
              const active = selectedModes.includes(m.id);
              return (
                <button key={m.id} type="button" onClick={() => toggleMode(m.id)} className={`bw-btn bw-btn-sm ${active ? 'bw-btn-solid' : ''}`} style={{ fontSize: '0.725rem', padding: '0.3rem 0.65rem' }}>
                  <span>{active ? '✓' : '+'}</span>
                  <span>{m.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)' }}>OTHER TELEMETRY DATASOURCES:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {otherModes.map(m => {
              const active = selectedModes.includes(m.id);
              return (
                <button key={m.id} type="button" onClick={() => toggleMode(m.id)} className={`bw-btn bw-btn-sm ${active ? 'bw-btn-solid' : ''}`} style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}>
                  <span>{active ? '✓' : '+'}</span>
                  <span>{m.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Mode Switcher */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem' }}>
        <button
          type="button"
          onClick={() => setLabTab('push')}
          className="bw-card"
          style={{
            textAlign: 'left',
            cursor: 'pointer',
            borderColor: labTab === 'push' ? 'var(--accent-solid)' : 'var(--border-subtle)',
            borderWidth: labTab === 'push' ? 2 : 1,
            backgroundColor: labTab === 'push' ? 'var(--bg-card-hover)' : 'var(--bg-card)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
          }}
        >
          <div style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: labTab === 'push' ? 'var(--accent-solid)' : 'var(--bg-input)', color: labTab === 'push' ? 'var(--accent-inverted)' : 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Send size={16} />
          </div>
          <div>
            <div style={{ fontSize: '0.825rem', fontWeight: 800 }}>1. Send Traffic TO Your Website</div>
            <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>
              Send bursts or steady requests from here to your website API to test your rate limiter (429).
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setLabTab('pull')}
          className="bw-card"
          style={{
            textAlign: 'left',
            cursor: 'pointer',
            borderColor: labTab === 'pull' ? 'var(--accent-solid)' : 'var(--border-subtle)',
            borderWidth: labTab === 'pull' ? 2 : 1,
            backgroundColor: labTab === 'pull' ? 'var(--bg-card-hover)' : 'var(--bg-card)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
          }}
        >
          <div style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: labTab === 'pull' ? 'var(--accent-solid)' : 'var(--bg-input)', color: labTab === 'pull' ? 'var(--accent-inverted)' : 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Sliders size={16} />
          </div>
          <div>
            <div style={{ fontSize: '0.825rem', fontWeight: 800 }}>2. Simulate Limits ON This MockAPI</div>
            <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>
              Add delays, bursts, or 429 limits when your website pulls data from this server.
            </div>
          </div>
        </button>
      </div>

      {!backendOnline && (
        <div className="bw-card" style={{ borderColor: 'var(--warning-border)', backgroundColor: 'var(--warning-bg)', color: 'var(--warning-text)', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.8rem' }}>
          <AlertTriangle size={16} />
          <span>Python backend (`server.py`) is offline. Start `python server.py` to execute live outbound HTTP pushes and 429 rate limiting.</span>
        </div>
      )}

      {/* 3A. Separate Per-Source Push Cards */}
      {labTab === 'push' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Activity size={14} />
              <span>INDEPENDENT OUTGOING PUSH CHANNELS ({selectedModes.length})</span>
            </div>
            {anyRunning && (
              <button type="button" className="bw-btn bw-btn-sm" onClick={handleStopAllJobs} style={{ backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger-text)', fontWeight: 700 }}>
                <Square size={11} fill="currentColor" />
                <span>Stop All Running Pushes</span>
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '1rem' }}>
            {selectedModes.map(m => (
              <PushJobCard
                key={m}
                mode={m}
                status={jobs[m]}
                backendOnline={backendOnline}
                isHighlighted={focusedMode === m}
                onStatusUpdate={(jid, st) => setJobs(prev => ({ ...prev, [jid]: st }))}
              />
            ))}
          </div>
        </>
      )}

      {/* 3B. Separate Per-Source Pull / MockAPI Shaper Cards */}
      {labTab === 'pull' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sliders size={14} />
              <span>INDEPENDENT MOCKAPI &amp; STREAM SHAPERS ({selectedModes.length})</span>
            </div>
            <button type="button" className="bw-btn bw-btn-sm" onClick={() => streamService.resetShaperLimiter()} disabled={!backendOnline}>
              <RefreshCw size={11} />
              <span>Reset All 429 Windows</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '1rem' }}>
            {selectedModes.map(m => (
              <PullShaperCard
                key={m}
                mode={m}
                initialShaper={shapers[m] || shapers.default || DEFAULT_SHAPER}
                backendOnline={backendOnline}
                isHighlighted={focusedMode === m}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
export default OutgoingThrottleLab;
