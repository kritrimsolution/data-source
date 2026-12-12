import React from 'react';
import { 
  TrendingUp, 
  Cpu, 
  ShoppingCart, 
  Activity, 
  CloudRain, 
  Share2, 
  ShieldAlert, 
  HeartPulse,
  ShoppingBag,
  Package,
  CreditCard,
  Layers
} from 'lucide-react';
import type { StreamRecord, StreamModeId } from '../types';

interface DomainVisualizerProps {
  records: StreamRecord[];
  mode: StreamModeId;
  modes?: StreamModeId[];
}

export const DomainVisualizer: React.FC<DomainVisualizerProps> = ({ records, mode, modes }) => {
  if (!records || records.length === 0) return null;
  const latest = records[records.length - 1] || {};

  // 0. MULTI-SOURCE COMBINED MATRIX
  if (modes && modes.length > 1) {
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <Layers size={15} />
            <span>MULTI-DATASOURCE LIVE FEED MATRIX ({modes.length} SOURCES)</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            MULTIPLEXED STREAM
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
          {modes.map(m => {
            const sub = records.filter(r => r._source_mode === m);
            const rec = sub[sub.length - 1];
            const keys = rec ? Object.keys(rec).filter(k => !k.startsWith('_') && k !== 'tick').slice(0, 4) : [];
            return (
              <div
                key={m}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: `1px solid ${rec?._anomaly_injected ? 'var(--danger-border)' : 'var(--border-subtle)'}`,
                  borderRadius: 6,
                  padding: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontWeight: 800, fontSize: '0.75rem' }}>{m.toUpperCase()}</span>
                  <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>{sub.length} rec</span>
                </div>
                {rec ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {keys.map(k => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{k}:</span>
                        <span className="mono" style={{ fontWeight: 600, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {String(rec[k] ?? '--')}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Awaiting first packet...</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // SHOPIFY ORDERS VISUALIZER
  if (mode === 'shopify_orders') {
    const recentOrders = records.slice(-6).reverse();
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <ShoppingBag size={15} />
            <span>SHOPIFY LIVE ORDER WEBHOOK STREAM</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            {latest.shop_domain || 'myshopify.com'}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {recentOrders.map((ord, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.725rem', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '0.45rem 0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ fontWeight: 800 }}>{ord.order_number || '#SHP'}</span>
                <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>{ord.webhook_topic}</span>
                <span style={{ color: 'var(--text-secondary)' }}>{ord.primary_product}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="mono" style={{ fontSize: '0.675rem', color: 'var(--text-muted)' }}>{ord.financial_status}</span>
                <span className="mono" style={{ fontWeight: 800 }}>${Number(ord.total_price || 0).toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // SHOPIFY INVENTORY VISUALIZER
  if (mode === 'shopify_inventory') {
    const skuMap: Record<string, StreamRecord> = {};
    records.slice(-30).forEach(r => {
      if (r.sku) skuMap[r.sku] = r;
    });
    const items = Object.values(skuMap).slice(0, 6);
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <Package size={15} />
            <span>SHOPIFY MULTI-WAREHOUSE INVENTORY LEVELS</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>SKU STOCK SYNC</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
          {items.map(it => {
            const isOut = it.stock_status === 'OUT_OF_STOCK';
            const isLow = it.stock_status === 'LOW_STOCK';
            return (
              <div key={it.sku} style={{ backgroundColor: isOut ? 'var(--danger-bg)' : 'var(--bg-surface)', border: `1px solid ${isOut ? 'var(--danger-border)' : 'var(--border-subtle)'}`, borderRadius: 6, padding: '0.65rem 0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: '0.725rem', fontWeight: 700 }}>{it.sku}</span>
                  <span className={`bw-badge ${isOut ? 'bw-badge-danger' : isLow ? 'bw-badge-warning' : 'bw-badge-outline'}`} style={{ fontSize: '0.6rem' }}>
                    {it.stock_status}
                  </span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>{it.product_title}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: '0.725rem' }} className="mono">
                  <span>Avail: <b>{it.available_qty}</b></span>
                  <span>{it.warehouse_location}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // SHOPIFY CHECKOUTS VISUALIZER
  if (mode === 'shopify_checkouts') {
    const recentChk = records.slice(-6).reverse();
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <CreditCard size={15} />
            <span>SHOPIFY CHECKOUT FUNNEL &amp; GATEWAY LATENCY</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>CHECKOUT TELEMETRY</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {recentChk.map((c, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.725rem', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '0.45rem 0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ fontWeight: 700 }}>{c.checkout_token}</span>
                <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.625rem' }}>{c.event_stage}</span>
                <span style={{ color: 'var(--text-muted)' }}>{c.gateway}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }} className="mono">
                <span style={{ color: Number(c.gateway_latency_ms) > 1000 ? 'var(--danger-text)' : 'var(--text-secondary)' }}>{c.gateway_latency_ms}ms</span>
                <span style={{ fontWeight: 800 }}>${Number(c.cart_value || 0).toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 1. MARKET VISUALIZER
  if (mode === 'market') {
    const STOCKS = ['AAPL', 'GOOGL', 'TSLA', 'AMZN', 'MSFT', 'NFLX', 'NVDA'];
    const stockMap: Record<string, StreamRecord> = {};
    records.slice(-40).forEach(r => {
      if (r.ticker) stockMap[r.ticker] = r;
    });

    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <TrendingUp size={15} />
            <span>EQUITY TICKER TAPE & ORDER BOOK SPREAD</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            STOCKS INGESTION
          </span>
        </div>

        {/* Stock Ticker Cards Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.75rem',
          marginBottom: '1rem'
        }}>
          {STOCKS.map(sym => {
            const item = stockMap[sym] || (latest.ticker === sym ? latest : { price: 150, change_pct: 0, spread: 0.1 });
            const change = Number(item.change_pct || 0);
            const isPos = change >= 0;

            return (
              <div 
                key={sym}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 6,
                  padding: '0.6rem 0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.8rem' }}>{sym}</span>
                  <span className="mono" style={{ fontSize: '0.7rem', fontWeight: 600, color: isPos ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                    {isPos ? `+${change.toFixed(2)}%` : `${change.toFixed(2)}%`}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                  ${Number(item.price || 0).toFixed(2)}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                  <span>BID: ${Number(item.bid || item.price || 0).toFixed(2)}</span>
                  <span>ASK: ${Number(item.ask || item.price || 0).toFixed(2)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Order Book Depth & Spread Meter */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '1rem',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 6,
          padding: '0.75rem 1rem'
        }}>
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              BID / ASK SPREAD RATIO
            </div>
            <div style={{ display: 'flex', height: 12, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border-muted)' }}>
              <div style={{ flex: 1, backgroundColor: 'var(--accent-solid)' }} />
              <div style={{ width: 4, backgroundColor: 'transparent' }} />
              <div style={{ flex: 1.05, backgroundColor: 'var(--border-strong)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', marginTop: 4, color: 'var(--text-muted)' }}>
              <span>BID DEPTH (49%)</span>
              <span>ASK DEPTH (51%)</span>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              RSI MOMENTUM & VOLATILITY PROFILE
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1, height: 12, backgroundColor: 'var(--bg-input)', borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                <div style={{ width: `${Math.min(100, Math.max(0, latest.rsi || 50))}%`, height: '100%', backgroundColor: 'var(--accent-solid)' }} />
              </div>
              <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                {Number(latest.rsi || 50).toFixed(1)} / 100
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', marginTop: 4, color: 'var(--text-muted)' }}>
              <span>OVERSOLD (0-30)</span>
              <span>OPTIMAL (50)</span>
              <span>OVERBOUGHT (70-100)</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. SENSOR GRID VISUALIZER
  if (mode === 'sensors') {
    const sensorList = [
      { id: 'sensor_A1', loc: 'Factory Floor', type: 'Temp', base: 72, unit: '°F' },
      { id: 'sensor_A2', loc: 'Factory Floor', type: 'Humidity', base: 45, unit: '%' },
      { id: 'sensor_B1', loc: 'Server Room', type: 'Temp', base: 65, unit: '°F' },
      { id: 'sensor_B2', loc: 'Server Room', type: 'Humidity', base: 30, unit: '%' },
      { id: 'sensor_C1', loc: 'Warehouse', type: 'Pressure', base: 1013, unit: 'hPa' },
      { id: 'sensor_C2', loc: 'Warehouse', type: 'Vibration', base: 0.05, unit: 'g' },
    ];

    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <Cpu size={15} />
            <span>INDUSTRIAL TELEMETRY SENSOR MATRIX</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            FACTORY GRID STATUS
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '0.85rem'
        }}>
          {sensorList.map(s => {
            const isCurrent = latest.sensor_id === s.id;
            const val = isCurrent ? Number(latest.value) : (s.base + (Math.sin(s.id.charCodeAt(7)) * 1.5));
            const status = isCurrent ? latest.status : 'OK';
            const isCrit = status === 'CRITICAL';

            return (
              <div
                key={s.id}
                style={{
                  backgroundColor: isCrit ? 'var(--danger-bg)' : 'var(--bg-surface)',
                  border: `1px solid ${isCrit ? 'var(--danger-border)' : isCurrent ? 'var(--border-bright)' : 'var(--border-subtle)'}`,
                  borderRadius: 6,
                  padding: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 700 }}>{s.id}</span>
                  <span className={`bw-badge ${isCrit ? 'bw-badge-danger' : 'bw-badge-outline'}`}>
                    {status}
                  </span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.loc} • {s.type}</div>
                <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 800, margin: '4px 0' }}>
                  {val.toFixed(s.type === 'Vibration' ? 3 : 1)} <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>{s.unit}</span>
                </div>
                {/* Level progress bar */}
                <div style={{ height: 6, backgroundColor: 'var(--bg-input)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, Math.max(10, (val / (s.base * 1.5)) * 100))}%`, height: '100%', backgroundColor: isCrit ? '#f87171' : 'var(--accent-solid)' }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. IPL CRICKET VISUALIZER
  if (mode === 'ipl') {
    const ballHistory = records.slice(-12);
    const winProb = Number(latest.win_probability || 50);

    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <Activity size={15} />
            <span>LIVE MATCH TIMELINE & WIN PROBABILITY GAUGE</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            MATCH #{latest.match_id || 'IPL2026_M08'}
          </span>
        </div>

        {/* Win Probability Dual Bar */}
        <div style={{ marginBottom: '1rem', backgroundColor: 'var(--bg-surface)', padding: '0.75rem 1rem', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 700, marginBottom: 6 }}>
            <span>{latest.batting_team || 'BAT'} ({winProb}%)</span>
            <span>WIN PROBABILITY</span>
            <span>{latest.bowling_team || 'BOWL'} ({100 - winProb}%)</span>
          </div>
          <div style={{ display: 'flex', height: 14, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border-muted)' }}>
            <div style={{ width: `${winProb}%`, backgroundColor: 'var(--accent-solid)', transition: 'width 0.3s ease' }} />
            <div style={{ width: `${100 - winProb}%`, backgroundColor: 'var(--border-strong)', transition: 'width 0.3s ease' }} />
          </div>
        </div>

        {/* Ball-by-ball Timeline Strip */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginRight: 4 }}>RECENT BALLS:</span>
          {ballHistory.map((b, idx) => {
            const isWicket = b.is_wicket;
            const isSix = b.runs === 6;
            const isFour = b.runs === 4;

            return (
              <div
                key={idx}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  fontFamily: 'var(--font-mono)',
                  backgroundColor: isWicket ? '#991b1b' : isSix ? 'var(--accent-solid)' : isFour ? 'var(--border-strong)' : 'var(--bg-surface)',
                  color: isWicket || isSix ? 'var(--accent-inverted)' : 'var(--text-primary)',
                  border: '1px solid var(--border-muted)',
                  flexShrink: 0
                }}
                title={`Over ${b.over}.${b.ball}: ${b.runs} runs (${b.batsman})`}
              >
                {isWicket ? 'W' : b.runs}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. E-COMMERCE VISUALIZER
  if (mode === 'ecommerce') {
    const recentEvents = records.slice(-6).reverse();
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <ShoppingCart size={15} />
            <span>REAL-TIME SALES CONVERSION & EVENT STREAM</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            CART / CHECKOUT METRICS
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1rem'
        }}>
          {/* Recent Orders Table */}
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 6, border: '1px solid var(--border-subtle)', padding: '0.75rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
              LIVE ACTIVITY TICKER
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {recentEvents.map((ev, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.725rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 4 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className="mono" style={{ fontWeight: 700 }}>{(ev.event_type || 'view').toUpperCase()}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{ev.product_name}</span>
                  </div>
                  <span className="mono" style={{ fontWeight: 700 }}>
                    {ev.revenue ? `$${Number(ev.revenue).toFixed(2)}` : `$${ev.price}`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Regional & Channel split */}
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 6, border: '1px solid var(--border-subtle)', padding: '0.75rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
              TRAFFIC DISTRIBUTION
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {['Mobile (55%)', 'Desktop (35%)', 'Tablet (10%)'].map((c, idx) => (
                <div key={c}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', marginBottom: 2 }}>
                    <span>{c}</span>
                  </div>
                  <div style={{ height: 6, backgroundColor: 'var(--bg-input)', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: idx === 0 ? '55%' : idx === 1 ? '35%' : '10%', height: '100%', backgroundColor: 'var(--accent-solid)' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 5. WEATHER VISUALIZER
  if (mode === 'weather') {
    const CITIES = ['Tokyo', 'London', 'New York', 'Mumbai', 'Sydney', 'Berlin'];
    const weatherMap: Record<string, StreamRecord> = {};
    records.slice(-30).forEach(r => {
      if (r.city) weatherMap[r.city] = r;
    });

    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <CloudRain size={15} />
            <span>GLOBAL WEATHER SENSOR RADAR</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            METEOROLOGICAL SENSORS
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.75rem'
        }}>
          {CITIES.map(c => {
            const w = weatherMap[c] || (latest.city === c ? latest : { temp_c: 20, aqi: 45, condition: 'Clear', wind_speed: 12 });
            return (
              <div
                key={c}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 6,
                  padding: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.8rem' }}>
                  <span>{c}</span>
                  <span className="mono">{w.temp_c}°C</span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{w.condition}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.675rem', marginTop: 4, color: 'var(--text-secondary)' }}>
                  <span>AQI: <strong className="mono">{w.aqi}</strong></span>
                  <span>WIND: <strong className="mono">{w.wind_speed} km/h</strong></span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 6. NETWORK VISUALIZER
  if (mode === 'network') {
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <ShieldAlert size={15} />
            <span>PACKET INGRESS & THREAT RADAR MATRIX</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            SOCKET STREAM
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '1rem',
          backgroundColor: 'var(--bg-surface)',
          padding: '0.85rem',
          borderRadius: 6,
          border: '1px solid var(--border-subtle)'
        }}>
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              PROTOCOL STREAM BREAKDOWN
            </div>
            <div style={{ display: 'flex', height: 12, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border-muted)', marginBottom: 6 }}>
              <div style={{ width: '45%', backgroundColor: 'var(--accent-solid)' }} title="HTTPS (45%)" />
              <div style={{ width: '30%', backgroundColor: 'var(--border-strong)' }} title="TCP (30%)" />
              <div style={{ width: '15%', backgroundColor: 'var(--border-muted)' }} title="UDP (15%)" />
              <div style={{ width: '10%', backgroundColor: 'var(--bg-card)' }} title="DNS (10%)" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
              <span>HTTPS (45%)</span>
              <span>TCP (30%)</span>
              <span>UDP (15%)</span>
              <span>DNS (10%)</span>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              SECURITY AUDIT STATUS
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <span className={`bw-badge ${latest.threat_level === 'CRITICAL' ? 'bw-badge-danger' : 'bw-badge-outline'}`}>
                  {latest.threat_level || 'LOW'} RISK
                </span>
                <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)', marginLeft: 8 }}>
                  {latest.threat_type || 'Clean'}
                </span>
              </div>
              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Loss: {latest.packet_loss_pct || 0}%
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 7. HEALTH / BIOMETRICS VISUALIZER
  if (mode === 'health') {
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <HeartPulse size={15} />
            <span>REAL-TIME BIOMETRIC ECG PULSE OSCILLOGRAM</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            USER: {latest.user_name || 'Vance, Alex'} (ID: {latest.user_id || 'U101'})
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '0.85rem'
        }}>
          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>HEART RATE PULSE</div>
            <div className="mono" style={{ fontSize: '1.4rem', fontWeight: 800 }}>{latest.heart_rate_bpm || 72} BPM</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{latest.activity || 'Resting'}</div>
          </div>

          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>BLOOD OXYGEN SpO2</div>
            <div className="mono" style={{ fontSize: '1.4rem', fontWeight: 800 }}>{latest.spo2_pct || 98.6}%</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Status: Optimal</div>
          </div>

          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>BLOOD PRESSURE</div>
            <div className="mono" style={{ fontSize: '1.4rem', fontWeight: 800 }}>{latest.bp_systolic || 120} / {latest.bp_diastolic || 80}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Temp: {latest.body_temp_c || 36.6}°C</div>
          </div>

          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>STRESS INDEX</div>
            <div className="mono" style={{ fontSize: '1.4rem', fontWeight: 800 }}>{latest.stress_level || 32} / 100</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Vitals Stable</div>
          </div>
        </div>
      </div>
    );
  }

  // 8. SOCIAL MEDIA VISUALIZER
  if (mode === 'social') {
    return (
      <div className="bw-card">
        <div className="bw-card-header">
          <div className="bw-card-title">
            <Share2 size={15} />
            <span>VIRAL TOPIC RADAR & SENTIMENT BALANCE</span>
          </div>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            ENGAGEMENT FEED
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>ACTIVE VIRAL THREAD</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{latest.hashtag || '#AI'}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Platform: <strong>{latest.platform}</strong> • Engagement: <strong className="mono">{latest.engagement_rate}%</strong>
            </div>
          </div>

          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>SENTIMENT BALANCE</div>
            <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 800 }}>{Number(latest.sentiment_score || 0).toFixed(2)}</div>
            <div style={{ height: 6, backgroundColor: 'var(--bg-input)', borderRadius: 3, overflow: 'hidden', marginTop: 8 }}>
              <div style={{ width: `${((Number(latest.sentiment_score || 0) + 1) / 2) * 100}%`, height: '100%', backgroundColor: 'var(--accent-solid)' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
