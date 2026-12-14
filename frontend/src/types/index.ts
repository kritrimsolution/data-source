export type StreamModeId = 
  | 'shopify_orders'
  | 'shopify_inventory'
  | 'shopify_checkouts'
  | 'ecommerce'
  | 'market' 
  | 'sensors' 
  | 'ipl' 
  | 'weather' 
  | 'social' 
  | 'network' 
  | 'health'
  | 'custom';

export interface ModeMeta {
  id: StreamModeId;
  name: string;
  description: string;
  category: string;
  icon: string;
  keyMetrics: string[];
  anomalyTypes: string[];
}

export interface StreamRecord {
  [key: string]: any;
  _timestamp?: number;
  _record_id?: number;
  _source_mode?: string;
  _anomaly_injected?: string;
  _error?: string;
}

export interface AnomalyEvent {
  id: string;
  timestamp: number;
  type: string;
  severity: 'CRITICAL' | 'WARNING' | 'ANOMALY';
  recordId: number;
  mode: string;
  message: string;
  record: StreamRecord;
}

export interface StreamStats {
  connected: boolean;
  backendOnline: boolean;
  mode: StreamModeId;
  modes: StreamModeId[];
  url: string;
  interval: number; // in seconds
  isPaused: boolean;
  totalRecords: number;
  anomaliesDetected: number;
  recordsPerSec: number;
  latencyMs: number;
  bufferSize: number;
}

export interface FieldProfile {
  name: string;
  type: 'number' | 'string' | 'boolean' | 'object' | 'null';
  count: number;
  nullCount: number;
  nullPct: number;
  min?: number;
  max?: number;
  avg?: number;
  lastValue: any;
  sparkline: number[];
}

export type ChartTimeWindow = '10s' | '30s' | '60s' | '3m' | 'all';
export type ThemeMode = 'dark' | 'light';
export type ViewTab = 'dashboard' | 'outgoing' | 'table' | 'anomalies' | 'profiler' | 'terminal';

export interface OutgoingShaperConfig {
  enabled: boolean;
  profile: string;
  interval: number;
  burst_size: number;
  delay_ms: number;
  jitter_ms: number;
  rate_limit_rpm: number;
  fail_rate_pct: number;
}

export type OutboundPattern = 'steady' | 'burst' | 'ramp' | 'spike';

export interface OutboundPushConfig {
  job_id?: string;
  target_url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'GET';
  modes: StreamModeId[];
  pattern: OutboundPattern;
  rate_rps: number;
  max_rps: number;
  burst_size: number;
  burst_interval_s: number;
  concurrency: number;
  batch_size: number;
  total_requests: number;
  duration_s: number;
  timeout_s: number;
  respect_retry_after: boolean;
  headers: Record<string, string>;
}

export interface OutboundLogEntry {
  seq: number;
  timestamp: number;
  source_mode: string;
  status_code: number;
  latency_ms: number;
  retry_after: string | null;
  rate_limit_remaining: string | null;
  error: string | null;
  body_preview: string;
}

export interface OutboundStatus {
  job_id?: string;
  running: boolean;
  stop_reason: string;
  config: OutboundPushConfig;
  started_at: number | null;
  elapsed_s: number;
  sent_count: number;
  completed_count: number;
  status_2xx: number;
  status_429: number;
  status_4xx_other: number;
  status_5xx: number;
  network_errors: number;
  throttled_pct: number;
  current_target_rps: number;
  actual_rps: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  min_latency_ms: number;
  max_latency_ms: number;
  last_retry_after: string | null;
  throttled_by_retry_after: boolean;
  recent_logs: OutboundLogEntry[];
}

export type ShaperMap = Record<string, OutgoingShaperConfig>;
export type OutboundJobsMap = Record<string, OutboundStatus>;

export interface LaneState {
  mode: StreamModeId;
  isPaused: boolean;
  interval: number;
  records: StreamRecord[];
  totalCount: number;
  anomalyCount: number;
}
