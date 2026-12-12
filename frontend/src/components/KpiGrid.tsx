import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { StreamRecord, StreamModeId } from '../types';

interface KpiGridProps {
  records: StreamRecord[];
  mode: StreamModeId;
  modes?: StreamModeId[];
}

interface KpiItem {
  id: string;
  label: string;
  value: string | number;
  unit?: string;
  subValue?: string;
  delta?: number;
  status?: 'normal' | 'warning' | 'critical' | 'highlight';
  sparkline: number[];
}

// Helper to draw mini SVG sparkline
const Sparkline: React.FC<{ data: number[]; height?: number; isPositive?: boolean }> = ({ 
  data, 
  height = 36 
}) => {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 120;
  const padding = 3;

  const points = data.map((val, idx) => {
    const x = padding + (idx / (data.length - 1)) * (width - padding * 2);
    const y = height - padding - ((val - min) / range) * (height - padding * 2);
    return `${x},${y}`;
  }).join(' ');

  const areaPoints = `${padding},${height} ${points} ${width - padding},${height}`;

  return (
    <svg width={width} height={height} style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id="sparkGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-solid)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="var(--accent-solid)" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill="url(#sparkGradient)" />
      <polyline
        points={points}
        fill="none"
        stroke="var(--accent-solid)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* End pulse circle */}
      {data.length > 0 && (
        <circle
          cx={padding + ((data.length - 1) / (data.length - 1)) * (width - padding * 2)}
          cy={height - padding - ((data[data.length - 1] - min) / range) * (height - padding * 2)}
          r="3"
          fill="var(--accent-solid)"
        />
      )}
    </svg>
  );
};

export const KpiGrid: React.FC<KpiGridProps> = ({ records, mode, modes }) => {
  if (!records || records.length === 0) return null;

  const latest = records[records.length - 1] || {};
  const prev = records.length > 1 ? records[records.length - 2] : latest;
  const activeModes = modes && modes.length > 1 ? modes : null;

  const computeKpis = (): KpiItem[] => {
    if (activeModes) {
      return activeModes.slice(0, 4).map(m => {
        const subset = records.filter(r => (r._source_mode || mode) === m);
        const lastRec = subset[subset.length - 1] || {};
        const numericKey = Object.keys(lastRec).find(k => !k.startsWith('_') && k !== 'tick' && typeof lastRec[k] === 'number');
        const val = numericKey ? lastRec[numericKey] : subset.length;
        const spark = numericKey ? subset.slice(-20).map(r => Number(r[numericKey] || 0)) : subset.slice(-20).map((_, idx) => idx + 1);
        return {
          id: m,
          label: `${m.toUpperCase()} (${subset.length} REC)`,
          value: typeof val === 'number' ? Number(val).toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(val ?? '--'),
          subValue: numericKey ? `Latest ${numericKey}` : 'Live multi-stream feed',
          status: lastRec._anomaly_injected ? 'critical' : 'normal',
          sparkline: spark,
        };
      });
    }

    switch (mode) {
      case 'shopify_orders': {
        const totals = records.map(r => Number(r.total_price || 0));
        const gmv = totals.reduce((a, b) => a + b, 0);
        const procs = records.map(r => Number(r.processing_ms || 0));
        return [
          {
            id: 'gmv',
            label: 'SHOPIFY GMV (STREAM)',
            value: `$${gmv.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            subValue: `Last: ${latest.order_number || '#SHP'} ($${Number(latest.total_price || 0).toFixed(2)})`,
            sparkline: totals.slice(-25),
          },
          {
            id: 'topic',
            label: 'WEBHOOK TOPIC',
            value: String(latest.webhook_topic || 'orders/create').toUpperCase(),
            subValue: `${latest.shop_domain || 'shopify'} • ${latest.financial_status || 'paid'}`,
            status: latest.risk_level === 'high' ? 'critical' : 'normal',
            sparkline: totals.slice(-25),
          },
          {
            id: 'items',
            label: 'LINE ITEMS / GATEWAY',
            value: `${latest.line_items_count || 1} items`,
            subValue: `${latest.payment_gateway || 'shopify_payments'} • ${latest.customer_tier || 'Repeat'}`,
            sparkline: records.map(r => Number(r.line_items_count || 1)).slice(-25),
          },
          {
            id: 'proc',
            label: 'WEBHOOK PROCESSING',
            value: `${latest.processing_ms || 75}`,
            unit: 'ms',
            subValue: `Risk: ${String(latest.risk_level || 'low').toUpperCase()}`,
            status: (latest.processing_ms || 0) > 350 ? 'warning' : 'normal',
            sparkline: procs.slice(-25),
          },
        ];
      }

      case 'shopify_inventory': {
        const avails = records.map(r => Number(r.available_qty || 0));
        const margins = records.map(r => Number(r.margin_pct || 0));
        return [
          {
            id: 'avail',
            label: `${latest.sku || 'SKU'} AVAILABLE`,
            value: Number(latest.available_qty ?? 0),
            unit: 'units',
            subValue: `${latest.warehouse_location || 'US-East'} • ${latest.stock_status || 'IN_STOCK'}`,
            status: latest.stock_status === 'OUT_OF_STOCK' ? 'critical' : latest.stock_status === 'LOW_STOCK' ? 'warning' : 'normal',
            sparkline: avails.slice(-25),
          },
          {
            id: 'committed',
            label: 'COMMITTED / INCOMING',
            value: `${latest.committed_qty ?? 0} / ${latest.incoming_qty ?? 0}`,
            subValue: latest.product_title || 'Catalog Item',
            sparkline: records.map(r => Number(r.committed_qty || 0)).slice(-25),
          },
          {
            id: 'margin',
            label: 'GROSS MARGIN',
            value: `${Number(latest.margin_pct ?? 50).toFixed(1)}`,
            unit: '%',
            subValue: `Price: $${Number(latest.unit_price || 0).toFixed(2)}`,
            status: Number(latest.margin_pct ?? 50) < 0 ? 'critical' : 'normal',
            sparkline: margins.slice(-25),
          },
          {
            id: 'sync',
            label: 'INVENTORY SYNC LATENCY',
            value: `${latest.sync_latency_ms || 42}`,
            unit: 'ms',
            subValue: `Vendor: ${latest.vendor || 'Shopify'}`,
            sparkline: records.map(r => Number(r.sync_latency_ms || 40)).slice(-25),
          },
        ];
      }

      case 'shopify_checkouts': {
        const vals = records.map(r => Number(r.cart_value || 0));
        const lats = records.map(r => Number(r.gateway_latency_ms || 180));
        return [
          {
            id: 'cart',
            label: 'CHECKOUT CART VALUE',
            value: `$${Number(latest.cart_value || 0).toFixed(2)}`,
            subValue: `${latest.items_count || 1} items • ${latest.currency || 'USD'}`,
            sparkline: vals.slice(-25),
          },
          {
            id: 'stage',
            label: 'FUNNEL STAGE',
            value: String(latest.event_stage || 'cart_created').toUpperCase(),
            subValue: latest.abandoned_reason ? `Reason: ${latest.abandoned_reason}` : `Payment: ${latest.payment_status || 'pending'}`,
            status: latest.payment_status === 'timeout' || latest.event_stage === 'refund_issued' ? 'critical' : 'normal',
            sparkline: vals.slice(-25),
          },
          {
            id: 'gw_lat',
            label: 'GATEWAY LATENCY',
            value: `${latest.gateway_latency_ms || 180}`,
            unit: 'ms',
            subValue: `Gateway: ${latest.gateway || 'shopify_payments'}`,
            status: Number(latest.gateway_latency_ms || 0) > 1000 ? 'critical' : 'normal',
            sparkline: lats.slice(-25),
          },
          {
            id: 'os',
            label: 'DEVICE / COUNTRY',
            value: `${latest.device_os || 'iOS'} / ${latest.country || 'US'}`,
            subValue: latest.is_recovered ? 'Recovered Cart' : `Discount: $${latest.discount_applied || 0}`,
            sparkline: lats.slice(-25),
          },
        ];
      }
      case 'market': {
        const prices = records.filter(r => r.price !== undefined).map(r => Number(r.price));
        const volumes = records.filter(r => r.volume !== undefined).map(r => Number(r.volume));
        const rsiVals = records.filter(r => r.rsi !== undefined).map(r => Number(r.rsi));
        const currentTicker = latest.ticker || 'AAPL';
        const currentPrice = latest.price || 0;
        const prevPrice = prev.price || currentPrice;
        const delta = prevPrice ? ((currentPrice - prevPrice) / prevPrice) * 100 : 0;

        return [
          {
            id: 'price',
            label: `${currentTicker} LIVE PRICE`,
            value: `$${Number(currentPrice).toFixed(2)}`,
            subValue: `Spread: $${latest.spread || 0.15}`,
            delta,
            sparkline: prices.slice(-25),
          },
          {
            id: 'volume',
            label: 'AGGREGATE VOLUME',
            value: Number(latest.volume || 0).toLocaleString(),
            unit: 'shares',
            subValue: `Peak: ${Math.max(...(volumes.slice(-25).length ? volumes.slice(-25) : [0])).toLocaleString()}`,
            sparkline: volumes.slice(-25),
          },
          {
            id: 'rsi',
            label: 'RSI MOMENTUM (14)',
            value: Number(latest.rsi || 50).toFixed(1),
            subValue: (latest.rsi || 50) > 70 ? 'OVERBOUGHT' : (latest.rsi || 50) < 30 ? 'OVERSOLD' : 'NEUTRAL',
            status: (latest.rsi || 50) > 70 || (latest.rsi || 50) < 30 ? 'warning' : 'normal',
            sparkline: rsiVals.slice(-25),
          },
          {
            id: 'sentiment',
            label: 'MARKET SENTIMENT',
            value: Number(latest.sentiment || 0).toFixed(2),
            subValue: (latest.sentiment || 0) > 0.2 ? 'BULLISH' : (latest.sentiment || 0) < -0.2 ? 'BEARISH' : 'NEUTRAL',
            sparkline: records.map(r => Number(r.sentiment || 0)).slice(-25),
          },
        ];
      }

      case 'sensors': {
        const temps = records.filter(r => r.sensor_type === 'temperature').map(r => Number(r.value));
        const hums = records.filter(r => r.sensor_type === 'humidity').map(r => Number(r.value));
        const vibs = records.filter(r => r.sensor_type === 'vibration').map(r => Number(r.value));

        return [
          {
            id: 'temp',
            label: 'FACTORY FLOOR TEMP',
            value: `${latest.sensor_type === 'temperature' ? latest.value : (temps[temps.length - 1] || 72.4)}`,
            unit: '°F',
            subValue: 'Base: 72.0 °F',
            status: (latest.value || 0) > 85 ? 'critical' : 'normal',
            sparkline: temps.slice(-25),
          },
          {
            id: 'hum',
            label: 'RELATIVE HUMIDITY',
            value: `${latest.sensor_type === 'humidity' ? latest.value : (hums[hums.length - 1] || 45.2)}`,
            unit: '%',
            subValue: 'Optimal: 40-50%',
            sparkline: hums.slice(-25),
          },
          {
            id: 'vibration',
            label: 'VIBRATION INDEX',
            value: `${latest.sensor_type === 'vibration' ? latest.value : (vibs[vibs.length - 1] || 0.052)}`,
            unit: 'g',
            subValue: 'Tolerance: 0.15g',
            status: latest.status === 'CRITICAL' ? 'critical' : 'normal',
            sparkline: vibs.slice(-25),
          },
          {
            id: 'battery',
            label: 'AVERAGE BATTERY',
            value: `${latest.battery_pct || 94.5}`,
            unit: '%',
            subValue: `Signal: ${latest.signal_dbm || -58} dBm`,
            sparkline: records.map(r => Number(r.battery_pct || 90)).slice(-25),
          },
        ];
      }

      case 'ecommerce': {
        const revs = records.map(r => Number(r.revenue || 0));
        const loads = records.map(r => Number(r.page_load_ms || 450));
        const totalRev = revs.reduce((a, b) => a + b, 0);

        return [
          {
            id: 'rev',
            label: 'TOTAL REVENUE (STREAM)',
            value: `$${totalRev.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            subValue: `Last Item: $${latest.price || 0}`,
            sparkline: revs.slice(-25),
          },
          {
            id: 'orders',
            label: 'ACTIVE EVENT',
            value: (latest.event_type || 'page_view').toUpperCase(),
            subValue: latest.product_name || 'Electronics item',
            sparkline: revs.slice(-25),
          },
          {
            id: 'latency',
            label: 'PAGE LOAD TIME',
            value: `${latest.page_load_ms || 420}`,
            unit: 'ms',
            subValue: 'Target: < 800ms',
            status: (latest.page_load_ms || 0) > 1000 ? 'warning' : 'normal',
            sparkline: loads.slice(-25),
          },
          {
            id: 'device',
            label: 'PRIMARY CHANNEL',
            value: (latest.device || 'mobile').toUpperCase(),
            subValue: `Region: ${latest.region || 'North America'}`,
            sparkline: loads.slice(-25),
          },
        ];
      }

      case 'ipl': {
        const runs = records.map(r => Number(r.total_runs || 0));
        const rr = records.map(r => Number(r.run_rate || 0));
        const winProb = records.map(r => Number(r.win_probability || 50));

        return [
          {
            id: 'score',
            label: 'MATCH SCORE',
            value: `${latest.total_runs || 0} / ${latest.wickets || 0}`,
            subValue: `Over ${latest.over || 0}.${latest.ball || 0} (${latest.batting_team || 'CSK'})`,
            sparkline: runs.slice(-25),
          },
          {
            id: 'run_rate',
            label: 'CURRENT RUN RATE',
            value: Number(latest.run_rate || 0).toFixed(2),
            subValue: `Target: ${latest.target || 186}`,
            sparkline: rr.slice(-25),
          },
          {
            id: 'win_prob',
            label: `${latest.batting_team || 'TEAM'} WIN PROBABILITY`,
            value: `${latest.win_probability || 50}`,
            unit: '%',
            subValue: `Bowler: ${latest.bowler || 'Bumrah'}`,
            sparkline: winProb.slice(-25),
          },
          {
            id: 'speed',
            label: 'DELIVERY SPEED',
            value: `${latest.bowl_speed_kph || 140.2}`,
            unit: 'km/h',
            subValue: latest.is_wicket ? 'WICKET!' : latest.is_six ? 'SIX (6)!' : latest.is_boundary ? 'FOUR (4)!' : 'DOT/RUN',
            status: latest.is_wicket ? 'critical' : latest.is_six ? 'highlight' : 'normal',
            sparkline: records.map(r => Number(r.bowl_speed_kph || 135)).slice(-25),
          },
        ];
      }

      case 'weather': {
        const temps = records.map(r => Number(r.temp_c || 20));
        const aqis = records.map(r => Number(r.aqi || 50));

        return [
          {
            id: 'temp',
            label: `${(latest.city || 'GLOBAL').toUpperCase()} TEMPERATURE`,
            value: `${latest.temp_c || 24.5}`,
            unit: '°C',
            subValue: `${latest.temp_f || 76.1} °F (${latest.condition || 'Clear'})`,
            sparkline: temps.slice(-25),
          },
          {
            id: 'aqi',
            label: 'AIR QUALITY INDEX (AQI)',
            value: latest.aqi || 42,
            subValue: (latest.aqi || 42) > 100 ? 'HAZARDOUS' : (latest.aqi || 42) > 50 ? 'MODERATE' : 'GOOD',
            status: (latest.aqi || 42) > 100 ? 'critical' : 'normal',
            sparkline: aqis.slice(-25),
          },
          {
            id: 'humidity',
            label: 'HUMIDITY',
            value: `${latest.humidity || 65}`,
            unit: '%',
            subValue: `Pressure: ${latest.pressure || 1013} hPa`,
            sparkline: records.map(r => Number(r.humidity || 60)).slice(-25),
          },
          {
            id: 'wind',
            label: 'WIND SPEED',
            value: `${latest.wind_speed || 12.4}`,
            unit: 'km/h',
            subValue: `Heading: ${latest.wind_dir || 'NE'}`,
            sparkline: records.map(r => Number(r.wind_speed || 10)).slice(-25),
          },
        ];
      }

      case 'network': {
        const bytes = records.map(r => Number(r.bytes_sent || 1000000) / 1024 / 1024);
        const lats = records.map(r => Number(r.latency_ms || 25));

        return [
          {
            id: 'bw',
            label: 'INGRESS THROUGHPUT',
            value: (Number(latest.bytes_sent || 0) / 1024 / 1024).toFixed(2),
            unit: 'MB/s',
            subValue: `Packets: ${Number(latest.packets || 0).toLocaleString()}`,
            sparkline: bytes.slice(-25),
          },
          {
            id: 'threat',
            label: 'THREAT LEVEL',
            value: (latest.threat_level || 'LOW').toUpperCase(),
            subValue: latest.threat_type || 'Normal Traffic',
            status: latest.threat_level === 'CRITICAL' ? 'critical' : latest.threat_level === 'WARNING' ? 'warning' : 'normal',
            sparkline: bytes.slice(-25),
          },
          {
            id: 'lat',
            label: 'NETWORK LATENCY',
            value: `${latest.latency_ms || 24.2}`,
            unit: 'ms',
            subValue: `Loss: ${latest.packet_loss_pct || 0}%`,
            status: (latest.latency_ms || 0) > 100 ? 'warning' : 'normal',
            sparkline: lats.slice(-25),
          },
          {
            id: 'proto',
            label: 'PROTOCOL / SOCKET',
            value: latest.protocol || 'HTTPS',
            subValue: `Source IP: ${latest.ip_src || '192.168.1.1'}`,
            sparkline: lats.slice(-25),
          },
        ];
      }

      case 'health': {
        const hrs = records.map(r => Number(r.heart_rate_bpm || 72));
        const spo2s = records.map(r => Number(r.spo2_pct || 98.5));

        return [
          {
            id: 'hr',
            label: 'HEART RATE (ECG)',
            value: latest.heart_rate_bpm || 72,
            unit: 'BPM',
            subValue: (latest.heart_rate_bpm || 72) > 120 ? 'TACHYCARDIA ALERT' : 'NORMAL SINUS RHYTHM',
            status: (latest.heart_rate_bpm || 72) > 140 ? 'critical' : 'normal',
            sparkline: hrs.slice(-25),
          },
          {
            id: 'spo2',
            label: 'BLOOD OXYGEN (SpO2)',
            value: `${latest.spo2_pct || 98.6}`,
            unit: '%',
            subValue: 'Optimal > 95%',
            status: (latest.spo2_pct || 98) < 90 ? 'critical' : 'normal',
            sparkline: spo2s.slice(-25),
          },
          {
            id: 'bp',
            label: 'BLOOD PRESSURE',
            value: `${latest.bp_systolic || 120} / ${latest.bp_diastolic || 80}`,
            unit: 'mmHg',
            subValue: `Body Temp: ${latest.body_temp_c || 36.6} °C`,
            sparkline: hrs.slice(-25),
          },
          {
            id: 'steps',
            label: 'STEPS / CALORIES',
            value: (latest.steps_total || 8400).toLocaleString(),
            unit: 'steps',
            subValue: `Burned: ${latest.calories_burned || 520} kcal`,
            sparkline: records.map(r => Number(r.calories_burned || 100)).slice(-25),
          },
        ];
      }

      case 'social': {
        const likes = records.map(r => Number(r.likes || 100));
        const eng = records.map(r => Number(r.engagement_rate || 2));

        return [
          {
            id: 'likes',
            label: 'ENGAGEMENT LIKES',
            value: Number(latest.likes || 0).toLocaleString(),
            subValue: `Reposts: ${Number(latest.reposts || 0).toLocaleString()}`,
            sparkline: likes.slice(-25),
          },
          {
            id: 'tag',
            label: 'TRENDING HASHTAG',
            value: latest.hashtag || '#AI',
            subValue: `Platform: ${latest.platform || 'X'}`,
            sparkline: likes.slice(-25),
          },
          {
            id: 'eng',
            label: 'ENGAGEMENT RATE',
            value: `${latest.engagement_rate || 4.2}`,
            unit: '%',
            subValue: 'Benchmark: 2.5%',
            sparkline: eng.slice(-25),
          },
          {
            id: 'sent',
            label: 'SENTIMENT INDEX',
            value: Number(latest.sentiment_score || 0).toFixed(2),
            subValue: (latest.sentiment_score || 0) > 0 ? 'POSITIVE' : 'NEGATIVE',
            sparkline: records.map(r => Number(r.sentiment_score || 0)).slice(-25),
          },
        ];
      }

      default: {
        const numericKeys = Object.keys(latest).filter(k => !k.startsWith('_') && typeof latest[k] === 'number');
        return numericKeys.slice(0, 4).map(k => {
          const vals = records.map(r => Number(r[k] || 0));
          return {
            id: k,
            label: k.toUpperCase().replace(/_/g, ' '),
            value: typeof latest[k] === 'number' ? Number(latest[k]).toFixed(2) : String(latest[k]),
            sparkline: vals.slice(-25),
          };
        });
      }
    }
  };

  const kpis = computeKpis();

  return (
    <div className="grid-kpis">
      {kpis.map(k => {
        const isCritical = k.status === 'critical';
        const isWarning = k.status === 'warning';

        return (
          <div 
            key={k.id} 
            className="bw-card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: 115,
              borderColor: isCritical ? 'var(--danger-border)' : isWarning ? 'var(--warning-border)' : undefined,
              backgroundColor: isCritical ? 'var(--danger-bg)' : isWarning ? 'var(--warning-bg)' : undefined,
            }}
          >
            {/* Header / Label */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ 
                fontSize: '0.675rem', 
                fontWeight: 700, 
                letterSpacing: '0.06em', 
                textTransform: 'uppercase',
                color: 'var(--text-secondary)' 
              }}>
                {k.label}
              </span>
              {k.delta !== undefined && (
                <span className="mono" style={{ 
                  fontSize: '0.7rem', 
                  fontWeight: 600,
                  display: 'flex', 
                  alignItems: 'center',
                  gap: 2,
                  color: k.delta > 0 ? 'var(--text-primary)' : 'var(--text-muted)'
                }}>
                  {k.delta > 0 ? <TrendingUp size={11} /> : k.delta < 0 ? <TrendingDown size={11} /> : <Minus size={11} />}
                  {k.delta > 0 ? `+${k.delta.toFixed(2)}%` : `${k.delta.toFixed(2)}%`}
                </span>
              )}
            </div>

            {/* Value & Sparkline Area */}
            <div style={{ 
              display: 'flex', 
              alignItems: 'flex-end', 
              justifyContent: 'space-between',
              margin: '0.5rem 0'
            }}>
              <div>
                <div className="mono" style={{ 
                  fontSize: '1.45rem', 
                  fontWeight: 800, 
                  letterSpacing: '-0.03em',
                  lineHeight: 1.1,
                  color: isCritical ? 'var(--danger-text)' : 'var(--text-primary)'
                }}>
                  {k.value}
                  {k.unit && <span style={{ fontSize: '0.8rem', fontWeight: 500, marginLeft: 4, color: 'var(--text-secondary)' }}>{k.unit}</span>}
                </div>
                {k.subValue && (
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    {k.subValue}
                  </div>
                )}
              </div>

              {/* Sparkline */}
              <div style={{ marginLeft: 8 }}>
                <Sparkline data={k.sparkline} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
