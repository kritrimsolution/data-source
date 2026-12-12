import React, { useState, useEffect } from 'react';
import { Radio, ArrowRight, Sparkles, Globe, Check, Link2 } from 'lucide-react';
import type { StreamStats } from '../types';

import { streamService } from '../services/streamService';

interface StreamUrlBarProps {
  stats: StreamStats;
  onOpenExternalModal?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

const PRESET_SOURCES = [
  { label: 'Shopify Stack (Orders + Inventory + Checkouts)', url: 'generator://shopify_orders,shopify_inventory,shopify_checkouts' },
  { label: 'All Commerce (Shopify + E-Commerce)', url: 'generator://shopify_orders,shopify_inventory,shopify_checkouts,ecommerce' },
  { label: 'Shopify Orders & Webhooks', url: 'generator://shopify_orders' },
  { label: 'Shopify Inventory & SKUs', url: 'generator://shopify_inventory' },
  { label: 'Shopify Checkouts & Refunds', url: 'generator://shopify_checkouts' },
  { label: 'Market Simulator (STOCKS)', url: 'generator://market' },
  { label: 'IoT Sensor Grid (FACTORY)', url: 'generator://sensors' },
  { label: 'E-Commerce Events (RETAIL)', url: 'generator://ecommerce' },
  { label: 'IPL Cricket Live (SPORTS)', url: 'generator://ipl' },
  { label: 'Weather Network (GLOBAL)', url: 'generator://weather' },
  { label: 'Social Media Feed (VIRAL)', url: 'generator://social' },
  { label: 'Network Traffic (SECURITY)', url: 'generator://network' },
  { label: 'Biometric Health (WEARABLES)', url: 'generator://health' },
  { label: 'CoinCap Crypto (WS)', url: 'wss://ws.coincap.io/prices?assets=bitcoin,ethereum,solana' },
  { label: 'USGS Earthquake API (JSON)', url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson' },
  { label: 'Wikimedia Recent Changes (SSE)', url: 'https://stream.wikimedia.org/v2/stream/recentchange' },
];

export const StreamUrlBar: React.FC<StreamUrlBarProps> = ({ stats, onOpenExternalModal }) => {
  const [inputUrl, setInputUrl] = useState(stats.url);
  const [showPresets, setShowPresets] = useState(false);
  const [justConnected, setJustConnected] = useState(false);

  // Synchronize inputUrl whenever active data source URL changes
  useEffect(() => {
    setInputUrl(stats.url);
  }, [stats.url]);

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputUrl.trim()) {
      streamService.setSourceUrl(inputUrl.trim());
      setJustConnected(true);
      setTimeout(() => setJustConnected(false), 2000);
    }
  };

  const handleSelectPreset = (url: string) => {
    setInputUrl(url);
    streamService.setSourceUrl(url);
    setShowPresets(false);
    setJustConnected(true);
    setTimeout(() => setJustConnected(false), 2000);
  };

  return (
    <div className="bw-card" style={{ padding: '0.6rem 1rem' }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem'
      }}>
        {/* URL Input Form */}
        <form 
          onSubmit={handleConnect}
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.5rem', 
            flex: 1, 
            minWidth: 280 
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', flexShrink: 0 }}>
            <Radio size={13} />
            <span style={{ fontSize: '0.725rem', fontWeight: 700, textTransform: 'uppercase' }}>SOURCE URI:</span>
          </div>

          <div style={{ position: 'relative', flex: 1 }}>
            <input
              type="text"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              placeholder="generator://mode, ws://..., https://..., wss://..."
              className="mono"
              style={{
                width: '100%',
                padding: '0.35rem 0.65rem',
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 6,
                color: 'var(--text-primary)',
                fontSize: '0.775rem',
                outline: 'none',
                transition: 'border-color 0.15s ease'
              }}
              onFocus={(e) => e.target.style.borderColor = 'var(--border-strong)'}
              onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
            />
          </div>

          <button 
            type="submit" 
            className={`bw-btn bw-btn-sm ${justConnected ? 'bw-btn-solid' : 'bw-btn-solid'}`}
            style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}
          >
            {justConnected ? <Check size={12} /> : <ArrowRight size={12} />}
            <span>{justConnected ? 'CONNECTED' : 'CONNECT'}</span>
          </button>

          {/* Quick Preset Selector */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="bw-btn bw-btn-sm"
              onClick={() => setShowPresets(!showPresets)}
              title="Select Source Preset"
              style={{ fontSize: '0.75rem' }}
            >
              <Sparkles size={11} />
              <span>PRESETS</span>
            </button>

            {showPresets && (
              <div style={{
                position: 'absolute',
                top: '100%',
                right: 0,
                marginTop: 6,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-muted)',
                borderRadius: 8,
                boxShadow: 'var(--shadow-lg)',
                zIndex: 70,
                width: 330,
                maxHeight: 380,
                overflowY: 'auto',
                padding: '0.35rem 0',
              }}>
                <div style={{ padding: '0.4rem 0.75rem', fontSize: '0.675rem', color: 'var(--text-muted)', fontWeight: 700, borderBottom: '1px solid var(--border-subtle)' }}>
                  SELECT STREAMING SOURCE PRESET
                </div>
                {PRESET_SOURCES.map(p => (
                  <div
                    key={p.url}
                    onClick={() => handleSelectPreset(p.url)}
                    style={{
                      padding: '0.45rem 0.75rem',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                      borderBottom: '1px solid var(--border-subtle)',
                      transition: 'background-color 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Link2 size={11} style={{ color: 'var(--text-muted)' }} />
                      <span>{p.label}</span>
                    </div>
                    <div className="mono" style={{ fontSize: '0.675rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.url}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Quick External Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {onOpenExternalModal && (
            <button
              type="button"
              className="bw-btn bw-btn-sm"
              onClick={onOpenExternalModal}
              title="Get live streaming URL for external websites (SSE, WebSocket, REST)"
              style={{ fontSize: '0.725rem', gap: '0.35rem' }}
            >
              <Globe size={11} />
              <span>EXTERNAL CLIENTS</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
export default StreamUrlBar;
