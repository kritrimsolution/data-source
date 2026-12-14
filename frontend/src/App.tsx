import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type { 
  StreamRecord, 
  StreamStats, 
  StreamModeId, 
  ThemeMode, 
  ViewTab, 
  AnomalyEvent,
  LaneState
} from './types';
import { streamService, multiLaneService } from './services/streamService';
import { Header } from './components/Header';
import { StreamUrlBar } from './components/StreamUrlBar';
import { KpiGrid } from './components/KpiGrid';
import { LiveWaveChart } from './components/LiveWaveChart';
import { DomainVisualizer } from './components/DomainVisualizer';
import { StreamTable, MultiSourceFullTables } from './components/StreamTable';
import { AnomalyLog } from './components/AnomalyLog';
import { SchemaProfiler } from './components/SchemaProfiler';
import { TerminalLogs } from './components/TerminalLogs';
import { RecordInspectorModal } from './components/RecordInspectorModal';
import { StreamStandbyHero } from './components/StreamStandbyHero';
import { ExternalStreamModal } from './components/ExternalStreamModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { QuickFeedBar } from './components/QuickFeedBar';
import { OutgoingThrottleLab } from './components/OutgoingThrottleLab';
import { MultiSourceLanes } from './components/MultiSourceLanes';


export const App: React.FC = () => {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [activeTab, setActiveTab] = useState<ViewTab>('dashboard');
  const [records, setRecords] = useState<StreamRecord[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyEvent[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<StreamRecord | null>(null);
  const [isExternalModalOpen, setIsExternalModalOpen] = useState<boolean>(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState<boolean>(false);
  const [showUrlBar, setShowUrlBar] = useState<boolean>(false);
  const [outboundRunning, setOutboundRunning] = useState<boolean>(false);
  const [focusedLabMode, setFocusedLabMode] = useState<StreamModeId | null>(null);
  const [fullTableFilter, setFullTableFilter] = useState<StreamModeId | 'all'>('all');
  const [lanes, setLanes] = useState<Record<string, LaneState>>({});

  const [stats, setStats] = useState<StreamStats>({
    connected: true,
    backendOnline: false,
    mode: 'market',
    modes: ['market'],
    url: 'generator://market',
    interval: 1.0,
    isPaused: true,
    totalRecords: 0,
    anomaliesDetected: 0,
    recordsPerSec: 1.0,
    latencyMs: 12,
    bufferSize: 0,
  });

  const recordCountRef = useRef(0);
  const anomalyCountRef = useRef(0);
  const lastSecondRecordCount = useRef(0);

  // Set Theme on document element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  }, []);

  const handleResetBuffer = useCallback(() => {
    setRecords([]);
    setAnomalies([]);
    recordCountRef.current = 0;
    anomalyCountRef.current = 0;
    lastSecondRecordCount.current = 0;
    setStats(prev => ({
      ...prev,
      totalRecords: 0,
      anomaliesDetected: 0,
      bufferSize: 0,
    }));
  }, []);

  const isMulti = stats.modes.length > 1;

  const effectiveRecords = useMemo(() => {
    if (!isMulti) return records;
    return Object.values(lanes)
      .flatMap(l => l.records)
      .sort((a, b) => (a._timestamp || 0) - (b._timestamp || 0))
      .slice(-500);
  }, [isMulti, lanes, records]);

  const anyLaneRunning = useMemo(() => {
    return Object.values(lanes).some(l => !l.isPaused);
  }, [lanes]);

  const effectiveStats = useMemo<StreamStats>(() => {
    if (!isMulti) return stats;
    const laneList = Object.values(lanes);
    const total = laneList.reduce((acc, l) => acc + l.totalCount, 0);
    const anom = laneList.reduce((acc, l) => acc + l.anomalyCount, 0);
    return {
      ...stats,
      isPaused: !anyLaneRunning,
      totalRecords: total,
      anomaliesDetected: anom,
      bufferSize: Math.min(500, effectiveRecords.length),
    };
  }, [isMulti, lanes, stats, anyLaneRunning, effectiveRecords.length]);

  // Keep persistent multi-source lanes synced without stopping existing running lanes
  useEffect(() => {
    if (stats.modes.length > 1) {
      multiLaneService.syncActiveModes(stats.modes, stats.backendOnline);
    } else {
      multiLaneService.syncActiveModes([], stats.backendOnline);
    }
  }, [stats.modes, stats.backendOnline]);

  useEffect(() => {
    const unsubLanes = multiLaneService.subscribe(setLanes);
    const unsubLaneAnom = multiLaneService.onAnomaly((ev) => {
      setAnomalies(prev => [ev, ...prev.slice(0, 99)]);
    });
    return () => {
      unsubLanes();
      unsubLaneAnom();
    };
  }, []);

  // Export Data functionality
  const handleExport = useCallback((format: 'json' | 'csv' | 'ndjson') => {
    if (effectiveRecords.length === 0) return;
    let blob: Blob;
    let filename = `stream_snapshot_${stats.mode}_${Date.now()}`;

    if (format === 'json') {
      blob = new Blob([JSON.stringify(effectiveRecords, null, 2)], { type: 'application/json' });
      filename += '.json';
    } else if (format === 'ndjson') {
      const text = effectiveRecords.map(r => JSON.stringify(r)).join('\n');
      blob = new Blob([text], { type: 'application/x-ndjson' });
      filename += '.ndjson';
    } else {
      // CSV format
      const keys = Array.from(new Set(effectiveRecords.flatMap(r => Object.keys(r))));
      const header = keys.join(',');
      const rows = effectiveRecords.map(r => keys.map(k => {
        const val = r[k];
        if (val === null || val === undefined) return '';
        if (typeof val === 'string' && val.includes(',')) return `"${val}"`;
        return String(val);
      }).join(','));
      blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv' });
      filename += '.csv';
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [effectiveRecords, stats.mode]);

  // Handle Mode Selection (single or multi-source; starts only when user clicks Start)
  const handleSelectModes = useCallback((newModes: StreamModeId[]) => {
    const clean = newModes.length > 0 ? newModes : (['market'] as StreamModeId[]);
    streamService.setModes(clean, false);
    setRecords([]);
    setAnomalies([]);
    recordCountRef.current = 0;
    anomalyCountRef.current = 0;
    lastSecondRecordCount.current = 0;
    const joined = clean.join(',') as StreamModeId;
    setStats(prev => ({
      ...prev,
      mode: joined,
      modes: clean,
      url: `generator://${joined}`,
      isPaused: true,
      totalRecords: 0,
      anomaliesDetected: 0,
      bufferSize: 0,
    }));
  }, []);

  const handleSelectMode = useCallback((newMode: StreamModeId) => {
    handleSelectModes([newMode]);
  }, [handleSelectModes]);

  const handleStartStream = useCallback(() => {
    streamService.start();
    setStats(prev => ({ ...prev, isPaused: false }));
  }, []);

  // Keyboard Shortcuts (Space for Play/Pause, 1-8 for modes, C for clear, E for export, T for theme, ? for help)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (stats.modes.length > 1) {
          if (multiLaneService.anyRunning()) multiLaneService.pauseAll(stats.modes);
          else multiLaneService.startAll(stats.modes);
        } else {
          streamService.togglePause();
          setStats(prev => ({ ...prev, isPaused: !prev.isPaused }));
        }
      } else if (e.key >= '1' && e.key <= '8') {
        const modeIndex = parseInt(e.key, 10) - 1;
        const modes: StreamModeId[] = ['shopify_orders', 'shopify_inventory', 'shopify_checkouts', 'ecommerce', 'market', 'sensors', 'ipl', 'weather'];
        if (modes[modeIndex]) {
          handleSelectMode(modes[modeIndex]);
        }
      } else if (e.key === 'c' || e.key === 'C') {
        handleResetBuffer();
      } else if (e.key === 'e' || e.key === 'E') {
        handleExport('csv');
      } else if (e.key === 't' || e.key === 'T') {
        toggleTheme();
      } else if (e.key === '?') {
        setIsShortcutsModalOpen(prev => !prev);
      } else if (e.key === 'Escape') {
        setSelectedRecord(null);
        setIsExternalModalOpen(false);
        setIsShortcutsModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleExport, handleResetBuffer, handleSelectMode, toggleTheme, stats.modes]);

  // Listen for stream records
  useEffect(() => {
    const unsubscribeRecords = streamService.subscribe((rec, isBackend) => {
      recordCountRef.current++;
      
      const isAnomaly = !!rec._anomaly_injected || rec.status === 'CRITICAL' || rec.threat_level === 'CRITICAL';
      if (isAnomaly) {
        anomalyCountRef.current++;
        const newAnomaly: AnomalyEvent = {
          id: `ANOM_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          timestamp: rec._timestamp || (Date.now() / 1000),
          type: rec._anomaly_injected || rec.threat_type || 'deviation_alert',
          severity: (rec.status === 'CRITICAL' || rec.threat_level === 'CRITICAL') ? 'CRITICAL' : 'WARNING',
          recordId: rec._record_id || recordCountRef.current,
          mode: rec._source_mode || streamService.getMode(),
          message: `Ingestion anomaly: ${rec._anomaly_injected || rec.threat_type || 'Significant metric spike'}`,
          record: rec,
        };

        setAnomalies(prev => [newAnomaly, ...prev.slice(0, 99)]);
      }

      setRecords(prev => {
        const next = [...prev, rec];
        if (next.length > 500) next.shift(); // 500 ring buffer
        return next;
      });

      setStats(prev => ({
        ...prev,
        backendOnline: isBackend,
        mode: streamService.getMode(),
        modes: streamService.getModes(),
        url: streamService.getUrl(),
        interval: streamService.getInterval(),
        isPaused: streamService.isStreamPaused(),
        totalRecords: recordCountRef.current,
        anomaliesDetected: anomalyCountRef.current,
        bufferSize: Math.min(500, recordCountRef.current),
      }));
    });

    const unsubscribeStatus = streamService.onStatusChange((backendOnline, mode, modes, url, isPaused) => {
      multiLaneService.setBackendOnline(backendOnline);
      setStats(prev => ({
        ...prev,
        backendOnline,
        mode,
        modes,
        url,
        isPaused,
      }));
    });

    const unsubscribeOutbound = streamService.onOutboundStatus((jobsMap) => {
      setOutboundRunning(Object.values(jobsMap).some(j => !!j?.running));
    });

    // Throughput calculator interval
    const throughputInterval = setInterval(() => {
      const current = recordCountRef.current;
      const rps = current - lastSecondRecordCount.current;
      lastSecondRecordCount.current = current;
      setStats(prev => ({
        ...prev,
        recordsPerSec: rps,
        latencyMs: Math.floor(8 + Math.random() * 8),
      }));
    }, 1000);

    return () => {
      unsubscribeRecords();
      unsubscribeStatus();
      unsubscribeOutbound();
      clearInterval(throughputInterval);
    };
  }, []);

  return (
    <div className="app-container">
      {/* Consolidated 2-Tier Sticky Header */}
      <Header
        stats={effectiveStats}
        theme={theme}
        onToggleTheme={toggleTheme}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'table') setFullTableFilter('all');
          setActiveTab(tab);
        }}
        onSelectMode={handleSelectMode}
        onSelectModes={handleSelectModes}
        onResetBuffer={handleResetBuffer}
        onExport={handleExport}
        onOpenExternalModal={() => setIsExternalModalOpen(true)}
        onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
        showUrlBar={showUrlBar}
        onToggleUrlBar={() => setShowUrlBar(prev => !prev)}
        outboundRunning={outboundRunning}
        anyLaneRunning={anyLaneRunning}
      />

      {/* Main Content Workspace */}
      <main className="main-content">
        {/* Optional Collapsible Source URI Bar (if toggled) */}
        {showUrlBar && (
          <StreamUrlBar 
            stats={stats} 
            onOpenExternalModal={() => setIsExternalModalOpen(true)} 
          />
        )}

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          stats.modes.length > 1 ? (
            <MultiSourceLanes
              modes={stats.modes}
              lanes={lanes}
              onSelectRecord={setSelectedRecord}
              onRemoveMode={(m) => {
                const next = stats.modes.filter(x => x !== m);
                handleSelectModes(next.length > 0 ? next : ['market']);
              }}
              onUpdateModes={handleSelectModes}
              onOpenOutgoingForMode={(m) => {
                setFocusedLabMode(m);
                setActiveTab('outgoing');
              }}
              onOpenFullTableForMode={(m) => {
                setFullTableFilter(m);
                setActiveTab('table');
              }}
            />
          ) : (
            <>
              {/* Stream Standby Banner (Sleek, integrated notification bar when paused) */}
              {stats.isPaused && (
                <StreamStandbyHero 
                  stats={stats} 
                  onStart={handleStartStream} 
                  onStep={() => streamService.step()} 
                />
              )}

              {/* Live Data Source Quick Feed Bar (Directly copyable link for external websites) */}
              <QuickFeedBar 
                mode={stats.mode}
                modes={stats.modes}
                interval={stats.interval} 
                onOpenModal={() => setIsExternalModalOpen(true)}
                onOpenOutgoingLab={() => {
                  setFocusedLabMode(stats.modes[0] || stats.mode);
                  setActiveTab('outgoing');
                }}
              />

              {/* Top Metric Strip: Telemetry KPI Cards */}
              <KpiGrid records={records} mode={stats.mode} modes={stats.modes} />

              {/* Balanced 2-Column Split Workspace */}
              <div className="dashboard-split-grid">
                {/* Left Column: Visual Analytics & Real-Time Waveform */}
                <div className="dashboard-col-main">
                  {/* Live Wave Oscilloscope Chart */}
                  <LiveWaveChart records={records} mode={stats.mode} />

                  {/* Specialized Domain Visualizer */}
                  <DomainVisualizer records={records} mode={stats.mode} modes={stats.modes} />
                </div>

                {/* Right Column: Live Ingestion Feed & Record Activity */}
                <div className="dashboard-col-feed">
                  <StreamTable 
                    records={records} 
                    onSelectRecord={setSelectedRecord} 
                    compact={true}
                    onViewFullTable={() => setActiveTab('table')}
                  />
                </div>
              </div>
            </>
          )
        )}

        {/* Outgoing Push & Throttle Lab Tab */}
        {activeTab === 'outgoing' && (
          <OutgoingThrottleLab
            activeModes={stats.modes}
            focusedMode={focusedLabMode}
            onApplyModesToDashboard={(modes) => {
              handleSelectModes(modes);
            }}
            backendOnline={stats.backendOnline}
          />
        )}

        {/* Full Table Tab (Separate Full Tables when multi-source, single Full Table otherwise) */}
        {activeTab === 'table' && (
          isMulti ? (
            <MultiSourceFullTables
              modes={stats.modes}
              lanes={lanes}
              initialFilterMode={fullTableFilter}
              onSelectRecord={setSelectedRecord}
            />
          ) : (
            <StreamTable 
              records={records} 
              onSelectRecord={setSelectedRecord} 
              compact={false}
            />
          )
        )}

        {/* Anomaly Log Tab */}
        {activeTab === 'anomalies' && (
          <AnomalyLog 
            anomalies={anomalies} 
            onSelectRecord={setSelectedRecord} 
            onClear={() => setAnomalies([])} 
          />
        )}

        {/* Schema Profiler Tab */}
        {activeTab === 'profiler' && (
          <SchemaProfiler records={effectiveRecords} mode={stats.mode} />
        )}

        {/* Terminal Logs Tab */}
        {activeTab === 'terminal' && (
          <TerminalLogs
            records={effectiveRecords}
            onClear={() => {
              if (isMulti) multiLaneService.clearAll(stats.modes);
              else setRecords([]);
            }}
          />
        )}
      </main>

      {/* Deep Record Inspector Modal */}
      <RecordInspectorModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
      />

      {/* External Website Stream Integration Modal */}
      <ExternalStreamModal
        isOpen={isExternalModalOpen}
        onClose={() => setIsExternalModalOpen(false)}
        currentMode={stats.mode}
        currentModes={stats.modes}
      />

      {/* Keyboard Shortcuts Accessibility Modal */}
      <ShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />
    </div>
  );
};
export default App;
