export type StreamModeId = 
  | 'market' 
  | 'sensors' 
  | 'ecommerce' 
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
export type ViewTab = 'dashboard' | 'table' | 'anomalies' | 'profiler' | 'terminal';
