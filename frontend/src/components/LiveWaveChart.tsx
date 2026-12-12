import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Activity, Eye, EyeOff } from 'lucide-react';
import type { StreamRecord, ChartTimeWindow } from '../types';

interface LiveWaveChartProps {
  records: StreamRecord[];
  mode: string;
}

export const LiveWaveChart: React.FC<LiveWaveChartProps> = ({ records, mode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>([]);
  const [timeWindow, setTimeWindow] = useState<ChartTimeWindow>('30s');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Discover numeric fields dynamically
  const availableMetrics = useMemo(() => {
    if (!records || records.length === 0) return [];
    const keys = new Set<string>();
    records.slice(-30).forEach(r => {
      Object.entries(r).forEach(([k, v]) => {
        if (!k.startsWith('_') && typeof v === 'number' && !isNaN(v) && k !== 'tick' && k !== 'match_id') {
          keys.add(k);
        }
      });
    });
    return Array.from(keys);
  }, [records]);

  // Reset selected metrics when mode changes
  useEffect(() => {
    setSelectedMetrics([]);
  }, [mode]);

  // Default metric selection based on mode
  useEffect(() => {
    if (availableMetrics.length > 0 && selectedMetrics.length === 0) {
      if (mode === 'shopify_orders' && availableMetrics.includes('total_price')) {
        setSelectedMetrics(['total_price', 'processing_ms'].filter(m => availableMetrics.includes(m)));
      } else if (mode === 'shopify_inventory' && availableMetrics.includes('available_qty')) {
        setSelectedMetrics(['available_qty', 'margin_pct'].filter(m => availableMetrics.includes(m)));
      } else if (mode === 'shopify_checkouts' && availableMetrics.includes('cart_value')) {
        setSelectedMetrics(['cart_value', 'gateway_latency_ms'].filter(m => availableMetrics.includes(m)));
      } else if (mode === 'ecommerce' && availableMetrics.includes('price')) {
        setSelectedMetrics(['price', 'page_load_ms'].filter(m => availableMetrics.includes(m)));
      } else if (mode === 'market' && availableMetrics.includes('price')) {
        setSelectedMetrics(['price', 'rsi']);
      } else if (mode === 'sensors' && availableMetrics.includes('value')) {
        setSelectedMetrics(['value']);
      } else if (mode === 'ipl' && availableMetrics.includes('runs')) {
        setSelectedMetrics(['runs', 'win_probability']);
      } else if (mode === 'health' && availableMetrics.includes('heart_rate_bpm')) {
        setSelectedMetrics(['heart_rate_bpm', 'spo2_pct']);
      } else if (mode === 'network' && availableMetrics.includes('latency_ms')) {
        setSelectedMetrics(['latency_ms']);
      } else {
        setSelectedMetrics([availableMetrics[0]]);
      }
    }
  }, [availableMetrics, mode, selectedMetrics.length]);

  // Filter records by time window
  const filteredRecords = useMemo(() => {
    if (!records || records.length === 0) return [];
    if (timeWindow === 'all') return records;

    const windowSeconds = timeWindow === '10s' ? 10 : timeWindow === '30s' ? 30 : timeWindow === '60s' ? 60 : 180;
    const now = records[records.length - 1]._timestamp || (Date.now() / 1000);
    const cutoff = now - windowSeconds;
    const res = records.filter(r => (r._timestamp || 0) >= cutoff);
    return res.length > 2 ? res : records.slice(-30);
  }, [records, timeWindow]);

  const toggleMetric = (m: string) => {
    if (selectedMetrics.includes(m)) {
      if (selectedMetrics.length > 1) {
        setSelectedMetrics(selectedMetrics.filter(k => k !== m));
      }
    } else {
      setSelectedMetrics([...selectedMetrics, m]);
    }
  };

  // Render high-performance 60fps Canvas Chart
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high-DPI retina display
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const padding = { top: 25, right: 55, bottom: 30, left: 55 };

    ctx.clearRect(0, 0, width, height);

    if (filteredRecords.length < 2 || selectedMetrics.length === 0) {
      ctx.fillStyle = '#71717a';
      ctx.font = '12px Geist Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Awaiting live data stream...', width / 2, height / 2);
      return;
    }

    // Gridlines
    const gridYCount = 5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;

    for (let i = 0; i <= gridYCount; i++) {
      const y = padding.top + (i / gridYCount) * (height - padding.top - padding.bottom);
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
    }

    // Color/Stroke styles for monochrome tiers
    const lineStyles = [
      { stroke: '#ffffff', dash: [], fill: 'rgba(255, 255, 255, 0.06)' },
      { stroke: '#a1a1aa', dash: [4, 4], fill: 'transparent' },
      { stroke: '#71717a', dash: [2, 2], fill: 'transparent' },
      { stroke: '#d4d4d8', dash: [6, 2], fill: 'transparent' },
    ];

    // Compute bounds and draw lines for each selected metric
    selectedMetrics.forEach((metricKey, metricIdx) => {
      const values = filteredRecords.map(r => Number(r[metricKey] || 0));
      const minVal = Math.min(...values);
      const maxVal = Math.max(...values);
      const range = maxVal - minVal || 1;
      const style = lineStyles[metricIdx % lineStyles.length];

      // Draw primary Y-axis labels for first metric
      if (metricIdx === 0) {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '10px Geist Mono, monospace';
        ctx.textAlign = 'right';
        for (let i = 0; i <= gridYCount; i++) {
          const y = padding.top + (i / gridYCount) * (height - padding.top - padding.bottom);
          const val = maxVal - (i / gridYCount) * range;
          ctx.fillText(val.toFixed(val > 100 ? 1 : 2), padding.left - 8, y + 3);
        }
      }

      // Draw path
      const points: { x: number; y: number }[] = [];
      const len = filteredRecords.length;

      ctx.beginPath();
      for (let i = 0; i < len; i++) {
        const x = padding.left + (i / (len - 1)) * (width - padding.left - padding.right);
        const y = height - padding.bottom - ((values[i] - minVal) / range) * (height - padding.top - padding.bottom);
        points.push({ x, y });
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      // Fill area under line for primary metric
      if (style.fill !== 'transparent') {
        ctx.save();
        ctx.lineTo(points[points.length - 1].x, height - padding.bottom);
        ctx.lineTo(points[0].x, height - padding.bottom);
        ctx.closePath();
        ctx.fillStyle = style.fill;
        ctx.fill();
        ctx.restore();
      }

      // Stroke line
      ctx.save();
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = metricIdx === 0 ? 2 : 1.5;
      ctx.setLineDash(style.dash);
      ctx.stroke();
      ctx.restore();

      // Current live pulse circle at the tip
      const lastPt = points[points.length - 1];
      ctx.fillStyle = style.stroke;
      ctx.beginPath();
      ctx.arc(lastPt.x, lastPt.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Anomaly Flags
    filteredRecords.forEach((r, idx) => {
      if (r._anomaly_injected) {
        const x = padding.left + (idx / (filteredRecords.length - 1)) * (width - padding.left - padding.right);
        
        // Red / Bright vertical marker line
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, padding.top);
        ctx.lineTo(x, height - padding.bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        // Anomaly Tag Label
        ctx.fillStyle = '#f87171';
        ctx.font = '9px Geist Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`⚡ ${r._anomaly_injected.toUpperCase()}`, x, padding.top - 8);
      }
    });

    // Crosshair Inspector
    if (hoverIndex !== null && hoverIndex >= 0 && hoverIndex < filteredRecords.length) {
      const hX = padding.left + (hoverIndex / (filteredRecords.length - 1)) * (width - padding.left - padding.right);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hX, padding.top);
      ctx.lineTo(hX, height - padding.bottom);
      ctx.stroke();
    }

  }, [filteredRecords, selectedMetrics, hoverIndex]);

  // Handle Mouse Hover for Crosshair
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || filteredRecords.length < 2) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const padding = { left: 55, right: 55 };
    const chartWidth = rect.width - padding.left - padding.right;

    if (x >= padding.left && x <= rect.width - padding.right) {
      const ratio = (x - padding.left) / chartWidth;
      const idx = Math.round(ratio * (filteredRecords.length - 1));
      setHoverIndex(idx);
    } else {
      setHoverIndex(null);
    }
  };

  const hoveredRecord = hoverIndex !== null ? filteredRecords[hoverIndex] : null;

  return (
    <div className="bw-card" ref={containerRef} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {/* Chart Header & Controls */}
      <div className="bw-card-header" style={{ marginBottom: 0 }}>
        <div className="bw-card-title">
          <Activity size={15} />
          <span>REAL-TIME MULTI-METRIC OSCILLOSCOPE</span>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            [60 FPS CANVAS]
          </span>
        </div>

        {/* Time Window Zoom */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="tab-group">
            {(['10s', '30s', '60s', '3m', 'all'] as ChartTimeWindow[]).map(tw => (
              <button
                key={tw}
                className={`tab-btn ${timeWindow === tw ? 'active' : ''}`}
                style={{ padding: '0.2rem 0.45rem', fontSize: '0.7rem' }}
                onClick={() => setTimeWindow(tw)}
              >
                {tw.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Metric Selector Pills */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
          METRICS:
        </span>
        {availableMetrics.map(m => {
          const isSelected = selectedMetrics.includes(m);
          return (
            <button
              key={m}
              className={`bw-btn bw-btn-sm ${isSelected ? 'bw-btn-solid' : ''}`}
              style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', borderRadius: 14 }}
              onClick={() => toggleMetric(m)}
            >
              {isSelected ? <Eye size={11} /> : <EyeOff size={11} />}
              <span className="mono">{m}</span>
            </button>
          );
        })}
      </div>

      {/* Canvas Area with Crosshair Inspector */}
      <div style={{ position: 'relative', width: '100%', height: 260 }}>
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIndex(null)}
          style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
        />

        {/* Floating Crosshair Tooltip */}
        {hoveredRecord && (
          <div style={{
            position: 'absolute',
            top: 10,
            right: 65,
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 6,
            padding: '0.45rem 0.75rem',
            boxShadow: 'var(--shadow-md)',
            pointerEvents: 'none',
            zIndex: 20,
            fontSize: '0.75rem',
            minWidth: 160
          }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem', marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
              <span>TICK #{hoveredRecord.tick || hoveredRecord._record_id}</span>
              <span>{new Date((hoveredRecord._timestamp || 0) * 1000).toLocaleTimeString()}</span>
            </div>
            {selectedMetrics.map(m => (
              <div key={m} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, margin: '2px 0' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{m}:</span>
                <span className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  {typeof hoveredRecord[m] === 'number' ? Number(hoveredRecord[m]).toFixed(3) : String(hoveredRecord[m])}
                </span>
              </div>
            ))}
            {hoveredRecord._anomaly_injected && (
              <div style={{ color: '#f87171', fontWeight: 700, fontSize: '0.7rem', marginTop: 4, borderTop: '1px solid var(--danger-border)', paddingTop: 3 }}>
                ⚠️ ANOMALY: {hoveredRecord._anomaly_injected}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
