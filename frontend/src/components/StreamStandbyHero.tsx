import React from 'react';
import { 
  Play, 
  StepForward, 
  TrendingUp, 
  Cpu, 
  ShoppingCart, 
  Activity, 
  CloudRain, 
  Share2, 
  ShieldAlert, 
  HeartPulse,
  SlidersHorizontal,
  ShoppingBag,
  Package,
  CreditCard,
  Layers
} from 'lucide-react';
import type { StreamStats, ModeMeta } from '../types';
import { streamService, MODES_CONFIG } from '../services/streamService';

interface StreamStandbyHeroProps {
  stats: StreamStats;
  onStart: () => void;
  onStep: () => void;
}

const ICON_MAP: Record<string, React.ReactNode> = {
  TrendingUp: <TrendingUp size={20} />,
  Cpu: <Cpu size={20} />,
  ShoppingCart: <ShoppingCart size={20} />,
  ShoppingBag: <ShoppingBag size={20} />,
  Package: <Package size={20} />,
  CreditCard: <CreditCard size={20} />,
  Layers: <Layers size={20} />,
  Activity: <Activity size={20} />,
  CloudRain: <CloudRain size={20} />,
  Share2: <Share2 size={20} />,
  ShieldAlert: <ShieldAlert size={20} />,
  HeartPulse: <HeartPulse size={20} />,
};

export const StreamStandbyHero: React.FC<StreamStandbyHeroProps> = ({ stats, onStart, onStep }) => {
  const isMulti = stats.modes && stats.modes.length > 1;
  const currentModeMeta: ModeMeta = isMulti
    ? {
        id: stats.mode,
        name: `Multi-Source Stream (${stats.modes.length} Active)`,
        description: `Simultaneously multiplexing: ${stats.modes.join(', ')}`,
        category: 'Multi-Source',
        icon: 'Layers',
        keyMetrics: [],
        anomalyTypes: []
      }
    : MODES_CONFIG.find(m => m.id === stats.mode) || {
        id: stats.mode,
        name: stats.mode.toUpperCase(),
        description: `Real-time data source streaming from ${stats.url}`,
        category: 'Universal Connector',
        icon: 'Activity',
        keyMetrics: ['value', 'status', 'tick'],
        anomalyTypes: ['anomaly_deviation']
      };

  const intervals = [
    { label: '50ms', value: 0.05 },
    { label: '250ms', value: 0.25 },
    { label: '500ms', value: 0.5 },
    { label: '1.0s', value: 1.0 },
    { label: '2.0s', value: 2.0 },
  ];

  return (
    <div className="standby-banner">
      {/* Left: Mode Metadata & Info */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{
          width: 42,
          height: 42,
          borderRadius: 8,
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-muted)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-primary)',
          flexShrink: 0
        }}>
          {ICON_MAP[currentModeMeta.icon] || <Activity size={20} />}
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 2 }}>
            <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {currentModeMeta.name}
            </span>
            <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.65rem' }}>
              {currentModeMeta.category.toUpperCase()}
            </span>
            <span className="bw-badge" style={{ backgroundColor: 'var(--bg-badge)', color: 'var(--text-secondary)', fontSize: '0.65rem' }}>
              PAUSED
            </span>
          </div>

          <p style={{ fontSize: '0.775rem', color: 'var(--text-secondary)', lineHeight: 1.3, maxWidth: 640 }}>
            {currentModeMeta.description} Click Start when ready — it stays running across all tabs until you pause.
          </p>
        </div>
      </div>

      {/* Right: Launch Actions & Interval */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        {/* Speed Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <SlidersHorizontal size={13} style={{ color: 'var(--text-muted)' }} />
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>SPEED:</span>
          <div className="tab-group">
            {intervals.map(i => (
              <button
                key={i.label}
                className={`tab-btn ${Math.abs(stats.interval - i.value) < 0.01 ? 'active' : ''}`}
                style={{ padding: '0.2rem 0.45rem', fontSize: '0.675rem' }}
                onClick={() => streamService.setInterval(i.value)}
              >
                {i.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step Tick Button */}
        <button
          className="bw-btn bw-btn-sm"
          onClick={onStep}
          title="Ingest single record"
          style={{ fontSize: '0.75rem' }}
        >
          <StepForward size={12} />
          <span>STEP</span>
        </button>

        {/* Primary Start Ingestion Button */}
        <button
          className="bw-btn bw-btn-solid"
          onClick={onStart}
          style={{
            padding: '0.5rem 1.15rem',
            fontSize: '0.85rem',
            fontWeight: 800,
            borderRadius: 6,
            gap: '0.5rem',
            boxShadow: 'var(--shadow-sm)'
          }}
          title="Start Live Ingestion (or press Space)"
        >
          <Play size={14} fill="currentColor" />
          <span>Start Stream</span>
          <kbd style={{ 
            fontSize: '0.65rem', 
            opacity: 0.8, 
            background: 'rgba(0,0,0,0.2)', 
            padding: '1px 5px', 
            borderRadius: 3, 
            marginLeft: 2 
          }}>
            Space
          </kbd>
        </button>
      </div>
    </div>
  );
};
export default StreamStandbyHero;
