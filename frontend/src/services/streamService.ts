import type {
  StreamRecord,
  StreamModeId,
  ModeMeta,
  OutgoingShaperConfig,
  OutboundPushConfig,
  OutboundStatus,
  ShaperMap,
  OutboundJobsMap,
  LaneState,
  AnomalyEvent,
} from '../types';

export const MODES_CONFIG: ModeMeta[] = [
  {
    id: 'shopify_orders',
    name: 'Shopify Orders & Webhooks',
    description: 'Live Shopify order lifecycle webhooks with line items, tax, discounts, gateways & fraud risk',
    category: 'Shopify / Commerce',
    icon: 'ShoppingBag',
    keyMetrics: ['total_price', 'subtotal_price', 'line_items_count', 'processing_ms'],
    anomalyTypes: ['whale_order', 'fraud_risk_order', 'chargeback_alert']
  },
  {
    id: 'shopify_inventory',
    name: 'Shopify Inventory & SKUs',
    description: 'Multi-warehouse SKU stock sync with committed/incoming quantities, margins & stockout alerts',
    category: 'Shopify / Catalog',
    icon: 'Package',
    keyMetrics: ['available_qty', 'committed_qty', 'unit_price', 'margin_pct', 'sync_latency_ms'],
    anomalyTypes: ['stockout_spike', 'oversell_risk', 'price_mismatch']
  },
  {
    id: 'shopify_checkouts',
    name: 'Shopify Checkouts & Refunds',
    description: 'Checkout funnel telemetry tracking cart stage, payment gateway latency, abandonments & refunds',
    category: 'Shopify / Funnel',
    icon: 'CreditCard',
    keyMetrics: ['cart_value', 'items_count', 'gateway_latency_ms', 'discount_applied'],
    anomalyTypes: ['gateway_timeout_spike', 'checkout_abandon_surge', 'high_value_refund']
  },
  {
    id: 'ecommerce',
    name: 'E-Commerce Events',
    description: 'Real-time event stream with views, carts, orders, revenue & flash surge spikes',
    category: 'Retail & Analytics',
    icon: 'ShoppingCart',
    keyMetrics: ['price', 'quantity', 'revenue', 'page_load_ms'],
    anomalyTypes: ['bulk_purchase', 'slow_response']
  },
  {
    id: 'market',
    name: 'Market Simulator',
    description: 'Multi-stock equity ticker stream with bid/ask, volume, RSI, MACD & price shocks',
    category: 'Finance',
    icon: 'TrendingUp',
    keyMetrics: ['price', 'volume', 'rsi', 'macd', 'change_pct'],
    anomalyTypes: ['price_spike', 'price_crash', 'volume_surge']
  },
  {
    id: 'sensors',
    name: 'IoT Sensor Grid',
    description: 'Industrial telemetry network monitoring temperature, humidity, pressure & vibration',
    category: 'Industrial IoT',
    icon: 'Cpu',
    keyMetrics: ['value', 'battery_pct', 'signal_dbm', 'status'],
    anomalyTypes: ['temp_extreme', 'vibration_spike', 'sensor_drift']
  },
  {
    id: 'ipl',
    name: 'IPL Live Cricket',
    description: 'Ball-by-ball match simulation with over timelines, batsman/bowler stats & win odds',
    category: 'Sports Telemetry',
    icon: 'Activity',
    keyMetrics: ['runs', 'total_runs', 'wickets', 'run_rate', 'win_probability'],
    anomalyTypes: ['extreme_pace']
  },
  {
    id: 'weather',
    name: 'Weather Station Network',
    description: 'Multi-city meteorological sensor grid with temperature, humidity, wind & AQI',
    category: 'Meteorology',
    icon: 'CloudRain',
    keyMetrics: ['temp_c', 'humidity', 'pressure', 'wind_speed', 'aqi'],
    anomalyTypes: ['temp_spike', 'pressure_drop', 'aqi_hazardous']
  },
  {
    id: 'social',
    name: 'Social Media Feed',
    description: 'Viral social feed with engagement metrics, sentiment scoring & trending tags',
    category: 'Social Intelligence',
    icon: 'Share2',
    keyMetrics: ['likes', 'reposts', 'comments', 'sentiment_score', 'engagement_rate'],
    anomalyTypes: ['viral_explosion', 'toxic_spike']
  },
  {
    id: 'network',
    name: 'Network Traffic Monitor',
    description: 'Live packet flow monitor with throughput, latency jitter, and cyber threat detection',
    category: 'Cybersecurity',
    icon: 'ShieldAlert',
    keyMetrics: ['bytes_sent', 'packets', 'latency_ms', 'packet_loss_pct', 'threat_level'],
    anomalyTypes: ['ddos_attack', 'port_scan', 'brute_force', 'data_exfiltration']
  },
  {
    id: 'health',
    name: 'Biometric Health Tracker',
    description: 'Wearable vitals telemetry tracking ECG pulse, SpO2, BP, calories & cardiac anomalies',
    category: 'Healthcare Telemetry',
    icon: 'HeartPulse',
    keyMetrics: ['heart_rate_bpm', 'spo2_pct', 'bp_systolic', 'body_temp_c', 'stress_level'],
    anomalyTypes: ['tachycardia', 'bradycardia', 'spo2_drop']
  }
];

// Helper for gaussian random number
function randn_bm(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// Client-Side Simulation Generator Engine (pure fallback and instant responsiveness)
class ClientGeneratorEngine {
  private modes: StreamModeId[] = ['market'];
  private tick = 0;
  private seq = 0;

  // Market state
  private stocks = {
    AAPL: { price: 189.5, start: 189.5, vol: 0.003, sector: 'Technology' },
    GOOGL: { price: 141.2, start: 141.2, vol: 0.0035, sector: 'Technology' },
    TSLA: { price: 248.9, start: 248.9, vol: 0.006, sector: 'Automotive' },
    AMZN: { price: 178.3, start: 178.3, vol: 0.004, sector: 'E-Commerce' },
    MSFT: { price: 415.6, start: 415.6, vol: 0.0025, sector: 'Technology' },
    NFLX: { price: 628.4, start: 628.4, vol: 0.005, sector: 'Entertainment' },
    NVDA: { price: 875.3, start: 875.3, vol: 0.007, sector: 'Technology' },
  };

  // Sensor state
  private sensors = [
    { id: 'sensor_A1', loc: 'Factory_Floor', type: 'temperature', base: 72.0, unit: '°F' },
    { id: 'sensor_A2', loc: 'Factory_Floor', type: 'humidity', base: 45.0, unit: '%' },
    { id: 'sensor_B1', loc: 'Server_Room', type: 'temperature', base: 65.0, unit: '°F' },
    { id: 'sensor_B2', loc: 'Server_Room', type: 'humidity', base: 30.0, unit: '%' },
    { id: 'sensor_C1', loc: 'Warehouse', type: 'pressure', base: 1013.0, unit: 'hPa' },
    { id: 'sensor_C2', loc: 'Warehouse', type: 'vibration', base: 0.05, unit: 'g' },
  ];

  // IPL State
  private iplMatch = {
    batting: 'CSK',
    bowling: 'MI',
    runs: 142,
    wickets: 3,
    over: 15,
    ball: 4,
    batsman: 'MS Dhoni',
    bowler: 'Jasprit Bumrah',
    target: 186
  };

  // Health state
  private healthUsers = [
    { id: 'U101', name: 'Alex Vance', age: 29, fit: 0.85, steps: 8420, cal: 520 },
    { id: 'U102', name: 'Elena Rostova', age: 34, fit: 0.92, steps: 11200, cal: 740 },
    { id: 'U103', name: 'Marcus Chen', age: 45, fit: 0.65, steps: 4300, cal: 310 },
  ];

  setMode(mode: StreamModeId) {
    this.modes = [mode];
    this.tick = 0;
  }

  setModes(modes: StreamModeId[]) {
    this.modes = modes.length > 0 ? modes : ['market'];
    this.tick = 0;
  }

  nextRecord(): StreamRecord {
    this.tick++;
    this.seq++;
    const now = Date.now() / 1000;
    const activeMode = this.modes[(this.seq - 1) % this.modes.length] || 'market';

    switch (activeMode) {
      case 'shopify_orders': {
        const shops = ['nordic-gear.myshopify.com', 'urban-threads.myshopify.com', 'velvet-beauty.myshopify.com', 'tech-haven-store.myshopify.com'];
        const products = [
          { sku: 'NG-JKT-BLK-M', title: 'Alpine Insulated Jacket', price: 189.0 },
          { sku: 'UT-SNK-WHT-42', title: 'Minimalist Leather Sneakers', price: 135.0 },
          { sku: 'VB-SRM-030', title: 'Hydra Glow Vitamin C Serum', price: 54.0 },
          { sku: 'TH-KBD-PRO', title: 'Tactile 75% Wireless Keyboard', price: 169.0 },
        ];
        const topics = ['orders/create', 'orders/paid', 'orders/updated', 'orders/fulfilled'];
        const gateways = ['shopify_payments', 'shop_pay', 'stripe', 'paypal'];
        const p = products[this.tick % products.length];
        const lineItems = 1 + (this.tick % 3);
        const subtotal = +(p.price * lineItems).toFixed(2);
        const discount = this.tick % 4 === 0 ? +(subtotal * 0.15).toFixed(2) : 0;
        const tax = +((subtotal - discount) * 0.08).toFixed(2);
        const total = +(subtotal - discount + tax).toFixed(2);
        const rec: StreamRecord = {
          order_id: 584920100000 + this.seq,
          order_number: `#SHP-${10400 + this.seq}`,
          shop_domain: shops[this.tick % shops.length],
          webhook_topic: topics[this.tick % topics.length],
          financial_status: this.tick % 7 === 0 ? 'pending' : 'paid',
          fulfillment_status: this.tick % 3 === 0 ? 'fulfilled' : 'unfulfilled',
          currency: 'USD',
          subtotal_price: subtotal,
          total_discounts: discount,
          total_tax: tax,
          shipping_price: subtotal > 150 ? 0 : 9.99,
          total_price: total,
          line_items_count: lineItems,
          primary_sku: p.sku,
          primary_product: p.title,
          payment_gateway: gateways[this.tick % gateways.length],
          customer_tier: this.tick % 5 === 0 ? 'VIP' : 'Repeat',
          shipping_country: ['US', 'CA', 'GB', 'DE', 'IN'][this.tick % 5],
          risk_level: 'low',
          processing_ms: +(65 + Math.random() * 45).toFixed(1),
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq,
          _source_mode: 'shopify_orders',
        };
        if (Math.random() < 0.03) {
          rec.risk_level = 'high';
          rec.total_price = +(2800 + Math.random() * 1500).toFixed(2);
          rec._anomaly_injected = 'fraud_risk_order';
        }
        return rec;
      }

      case 'shopify_inventory': {
        const skus = [
          { sku: 'NG-JKT-BLK-M', title: 'Alpine Insulated Jacket', vendor: 'NordicGear', price: 189.0, cost: 72.0 },
          { sku: 'UT-SNK-WHT-42', title: 'Minimalist Leather Sneakers', vendor: 'UrbanThreads', price: 135.0, cost: 48.0 },
          { sku: 'TH-KBD-PRO', title: 'Tactile 75% Wireless Keyboard', vendor: 'TechHaven', price: 169.0, cost: 68.0 },
          { sku: 'NG-BPK-28L', title: 'Waterproof Commuter Backpack', vendor: 'NordicGear', price: 112.0, cost: 39.0 },
        ];
        const warehouses = ['US-East-NJ', 'US-West-LA', 'EU-Central-DE', 'IN-West-BOM'];
        const item = skus[this.tick % skus.length];
        const avail = Math.max(0, Math.floor(45 - (this.tick % 50) + Math.random() * 15));
        const rec: StreamRecord = {
          inventory_item_id: 4400100000 + (this.tick % 40),
          sku: item.sku,
          product_title: item.title,
          vendor: item.vendor,
          warehouse_location: warehouses[this.tick % warehouses.length],
          available_qty: avail,
          committed_qty: Math.min(avail, Math.floor(Math.random() * 8)),
          incoming_qty: avail < 15 ? 80 : 0,
          unit_price: item.price,
          cost_per_item: item.cost,
          margin_pct: +(((item.price - item.cost) / item.price) * 100).toFixed(1),
          stock_status: avail === 0 ? 'OUT_OF_STOCK' : avail <= 15 ? 'LOW_STOCK' : 'IN_STOCK',
          sync_latency_ms: +(35 + Math.random() * 25).toFixed(1),
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq,
          _source_mode: 'shopify_inventory',
        };
        if (avail === 0 || Math.random() < 0.03) {
          rec.available_qty = 0;
          rec.stock_status = 'OUT_OF_STOCK';
          rec._anomaly_injected = 'stockout_spike';
        }
        return rec;
      }

      case 'shopify_checkouts': {
        const stages = ['cart_created', 'shipping_selected', 'payment_attempted', 'checkout_completed', 'checkout_abandoned', 'refund_issued'];
        const gateways = ['shopify_payments', 'shop_pay', 'apple_pay', 'stripe', 'paypal'];
        const stage = stages[this.tick % stages.length];
        const cartVal = +(45 + Math.random() * 280).toFixed(2);
        const rec: StreamRecord = {
          checkout_token: `chk_${10000 + this.seq}`,
          shop_domain: 'nordic-gear.myshopify.com',
          event_stage: stage,
          currency: 'USD',
          cart_value: cartVal,
          items_count: 1 + (this.tick % 4),
          discount_applied: this.tick % 3 === 0 ? 15.0 : 0.0,
          gateway: gateways[this.tick % gateways.length],
          gateway_latency_ms: +(140 + Math.random() * 140).toFixed(1),
          payment_status: stage === 'checkout_completed' ? 'approved' : stage === 'refund_issued' ? 'refunded' : stage === 'checkout_abandoned' ? 'declined' : 'pending',
          abandoned_reason: stage === 'checkout_abandoned' ? 'high_shipping' : null,
          device_os: ['iOS', 'Android', 'macOS', 'Windows'][this.tick % 4],
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq,
          _source_mode: 'shopify_checkouts',
        };
        if (Math.random() < 0.03) {
          rec.gateway_latency_ms = 5420.0;
          rec.payment_status = 'timeout';
          rec._anomaly_injected = 'gateway_timeout_spike';
        }
        return rec;
      }
      case 'market': {
        const tickers = Object.keys(this.stocks) as (keyof typeof this.stocks)[];
        const ticker = tickers[this.tick % tickers.length];
        const info = this.stocks[ticker];
        const shock = randn_bm();
        info.price = Math.max(1, +(info.price * (1 + 0.0001 + info.vol * shock)).toFixed(2));
        const spread = +(info.price * (0.001 + Math.random() * 0.002)).toFixed(2);
        const bid = +(info.price - spread / 2).toFixed(2);
        const ask = +(info.price + spread / 2).toFixed(2);
        const volume = Math.floor(25000 + Math.random() * 150000);
        const change_pct = +(((info.price - info.start) / info.start) * 100).toFixed(2);
        const rsi = +(50 + 25 * Math.sin(this.tick / 10) + randn_bm() * 5).toFixed(1);
        const macd = +(Math.sin(this.tick / 15) * 1.5 + randn_bm() * 0.2).toFixed(3);

        const rec: StreamRecord = {
          ticker,
          price: info.price,
          bid,
          ask,
          spread,
          volume,
          change_pct,
          rsi: Math.max(0, Math.min(100, rsi)),
          macd,
          sector: info.sector,
          sentiment: +(Math.sin(this.tick / 20) * 0.5 + randn_bm() * 0.1).toFixed(2),
          market_cap_B: +(info.price * 1.8).toFixed(1),
          pe_ratio: +(22 + randn_bm() * 3).toFixed(1),
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        // Anomaly chance ~3%
        if (Math.random() < 0.03) {
          rec.price = +(rec.price * 1.12).toFixed(2);
          rec._anomaly_injected = 'price_spike';
        }
        return rec;
      }

      case 'sensors': {
        const s = this.sensors[this.tick % this.sensors.length];
        let val = s.base + Math.sin(this.tick / 15) * 3 + randn_bm() * (s.type === 'vibration' ? 0.01 : 1.2);
        if (s.type === 'vibration') val = Math.max(0.01, Math.abs(val));
        val = +val.toFixed(2);
        const battery = +(98 - this.tick * 0.01 + randn_bm() * 0.2).toFixed(1);
        const signal = Math.floor(-55 + randn_bm() * 6);
        const status = Math.random() < 0.04 ? 'WARNING' : 'OK';

        const rec: StreamRecord = {
          sensor_id: s.id,
          location: s.loc,
          sensor_type: s.type,
          value: val,
          unit: s.unit,
          battery_pct: Math.max(5, battery),
          signal_dbm: signal,
          status,
          firmware: 'v2.4.0',
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        if (Math.random() < 0.03) {
          rec.value = +(rec.value * 2.4).toFixed(2);
          rec.status = 'CRITICAL';
          rec._anomaly_injected = 'vibration_spike';
        }
        return rec;
      }

      case 'ecommerce': {
        const products = [
          { id: 'P001', name: 'Studio Pro Headphones', category: 'Electronics', price: 199.99 },
          { id: 'P002', name: 'Minimalist Mechanical Keyboard', category: 'Computing', price: 149.00 },
          { id: 'P003', name: 'Monochrome Smart Watch', category: 'Wearables', price: 289.50 },
          { id: 'P004', name: 'Ergonomic Desk Mat', category: 'Office', price: 34.00 },
          { id: 'P005', name: 'Titanium Water Bottle', category: 'Lifestyle', price: 48.00 },
        ];
        const events = ['page_view', 'page_view', 'add_to_cart', 'purchase', 'wishlist'];
        const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];
        const devices = ['mobile', 'desktop', 'tablet'];

        const p = products[Math.floor(Math.random() * products.length)];
        const ev = events[Math.floor(Math.random() * events.length)];
        const qty = ev === 'purchase' ? Math.floor(1 + Math.random() * 3) : 0;
        const revenue = +(qty * p.price).toFixed(2);

        const rec: StreamRecord = {
          event_type: ev,
          product_id: p.id,
          product_name: p.name,
          category: p.category,
          price: p.price,
          quantity: qty,
          revenue,
          region: regions[Math.floor(Math.random() * regions.length)],
          device: devices[Math.floor(Math.random() * devices.length)],
          user_id: `U${1000 + (this.tick % 80)}`,
          page_load_ms: Math.floor(450 + randn_bm() * 90),
          is_returning: Math.random() > 0.45,
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        if (Math.random() < 0.025) {
          rec.quantity = 45;
          rec.revenue = +(45 * p.price).toFixed(2);
          rec.event_type = 'purchase';
          rec._anomaly_injected = 'bulk_purchase';
        }
        return rec;
      }

      case 'ipl': {
        const ballRuns = [0, 1, 1, 2, 4, 6, 0];
        const isWicket = Math.random() < 0.05;
        const runs = isWicket ? 0 : ballRuns[Math.floor(Math.random() * ballRuns.length)];
        
        this.iplMatch.ball++;
        if (this.iplMatch.ball > 6) {
          this.iplMatch.ball = 1;
          this.iplMatch.over++;
        }
        this.iplMatch.runs += runs;
        if (isWicket) this.iplMatch.wickets++;

        const runRate = +(this.iplMatch.runs / Math.max(1, (this.iplMatch.over + this.iplMatch.ball / 6))).toFixed(2);
        const winProb = Math.max(5, Math.min(95, Math.floor(50 + (runRate - 8.5) * 8 - this.iplMatch.wickets * 6)));

        const rec: StreamRecord = {
          match_id: 'IPL2026_M08',
          batting_team: this.iplMatch.batting,
          bowling_team: this.iplMatch.bowling,
          over: this.iplMatch.over,
          ball: this.iplMatch.ball,
          over_ball: +(this.iplMatch.over + this.iplMatch.ball / 10).toFixed(1),
          batsman: this.iplMatch.batsman,
          bowler: this.iplMatch.bowler,
          runs,
          total_runs: this.iplMatch.runs,
          wickets: this.iplMatch.wickets,
          run_rate: runRate,
          win_probability: winProb,
          target: this.iplMatch.target,
          is_boundary: runs === 4 || runs === 6,
          is_six: runs === 6,
          is_wicket: isWicket,
          bowl_speed_kph: +(138 + randn_bm() * 5).toFixed(1),
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        if (Math.random() < 0.02) {
          rec.bowl_speed_kph = 161.4;
          rec._anomaly_injected = 'extreme_pace';
        }
        return rec;
      }

      case 'weather': {
        const cities = [
          { name: 'Tokyo', base: 18, hum: 65 },
          { name: 'London', base: 12, hum: 75 },
          { name: 'New York', base: 16, hum: 58 },
          { name: 'Mumbai', base: 31, hum: 78 },
          { name: 'Sydney', base: 22, hum: 60 },
          { name: 'Berlin', base: 14, hum: 68 },
        ];
        const c = cities[this.tick % cities.length];
        const temp = +(c.base + Math.sin(this.tick / 10) * 4 + randn_bm() * 0.8).toFixed(1);
        const hum = Math.floor(c.hum + randn_bm() * 4);
        const press = +(1013 + Math.sin(this.tick / 20) * 8 + randn_bm() * 1).toFixed(1);
        const wind = +(14 + randn_bm() * 4).toFixed(1);
        const aqi = Math.floor(45 + Math.sin(this.tick / 8) * 20 + Math.random() * 15);

        const rec: StreamRecord = {
          city: c.name,
          temp_c: temp,
          temp_f: +(temp * 1.8 + 32).toFixed(1),
          humidity: Math.max(10, Math.min(100, hum)),
          pressure: press,
          wind_speed: Math.max(0, wind),
          wind_dir: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][this.tick % 8],
          aqi,
          condition: aqi > 70 ? 'Haze' : temp > 25 ? 'Clear' : 'Partly Cloudy',
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        if (Math.random() < 0.02) {
          rec.temp_c = +(rec.temp_c + 15).toFixed(1);
          rec._anomaly_injected = 'temp_spike';
        }
        return rec;
      }

      case 'social': {
        const tags = ['#AI', '#Web3', '#MonochromeUI', '#DesignSystem', '#LiveStream', '#FinTech'];
        const platforms = ['X', 'LinkedIn', 'Threads', 'Bluesky'];
        const likes = Math.floor(120 + Math.random() * 850);
        const reposts = Math.floor(likes * (0.15 + Math.random() * 0.3));
        const comments = Math.floor(likes * (0.05 + Math.random() * 0.1));
        const sentiment = +(Math.sin(this.tick / 6) * 0.6 + randn_bm() * 0.2).toFixed(2);

        const rec: StreamRecord = {
          post_id: `POST_${10000 + this.tick}`,
          platform: platforms[this.tick % platforms.length],
          hashtag: tags[this.tick % tags.length],
          likes,
          reposts,
          comments,
          sentiment_score: Math.max(-1, Math.min(1, sentiment)),
          engagement_rate: +(((likes + reposts * 2 + comments * 3) / 5000) * 100).toFixed(2),
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        if (Math.random() < 0.03) {
          rec.likes = likes * 15;
          rec.reposts = reposts * 20;
          rec.engagement_rate = +(rec.engagement_rate * 8).toFixed(2);
          rec._anomaly_injected = 'viral_explosion';
        }
        return rec;
      }

      case 'network': {
        const protocols = ['TCP', 'UDP', 'HTTPS', 'DNS', 'WSS'];
        const bytes = Math.floor(1250000 + randn_bm() * 300000);
        const latency = +(24 + Math.sin(this.tick / 12) * 8 + randn_bm() * 3).toFixed(1);
        const packetLoss = +(Math.max(0, Math.sin(this.tick / 18) * 0.4 + randn_bm() * 0.1)).toFixed(2);
        let threatLevel = 'LOW';
        let threatType = 'None';

        if (Math.random() < 0.05) {
          threatLevel = Math.random() < 0.3 ? 'CRITICAL' : 'WARNING';
          threatType = ['DDoS Flood', 'Port Sweep', 'Auth Spike', 'TLS Downgrade'][Math.floor(Math.random() * 4)];
        }

        const rec: StreamRecord = {
          ip_src: `192.168.1.${10 + (this.tick % 50)}`,
          ip_dst: `10.0.0.${1 + (this.tick % 20)}`,
          protocol: protocols[this.tick % protocols.length],
          bytes_sent: Math.max(10000, bytes),
          packets: Math.floor(bytes / 1200),
          latency_ms: Math.max(2, latency),
          packet_loss_pct: packetLoss,
          threat_level: threatLevel,
          threat_type: threatType,
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        if (threatLevel === 'CRITICAL') {
          rec._anomaly_injected = 'ddos_attack';
          rec.latency_ms = 420.5;
        }
        return rec;
      }

      case 'health': {
        const u = this.healthUsers[this.tick % this.healthUsers.length];
        const hr = Math.floor(72 + Math.sin(this.tick / 8) * 12 + randn_bm() * 3);
        const spo2 = +(98.5 + randn_bm() * 0.4).toFixed(1);
        const systolic = Math.floor(120 + Math.sin(this.tick / 12) * 8 + randn_bm() * 2);
        const diastolic = Math.floor(78 + randn_bm() * 2);
        const temp = +(36.6 + randn_bm() * 0.15).toFixed(1);
        u.steps += Math.floor(2 + Math.random() * 5);
        u.cal += +(0.1 + Math.random() * 0.2).toFixed(1);

        const rec: StreamRecord = {
          user_id: u.id,
          user_name: u.name,
          age: u.age,
          heart_rate_bpm: hr,
          spo2_pct: Math.min(100, Math.max(80, spo2)),
          bp_systolic: systolic,
          bp_diastolic: diastolic,
          body_temp_c: temp,
          steps_total: u.steps,
          calories_burned: +u.cal.toFixed(1),
          stress_level: Math.floor(25 + Math.sin(this.tick / 10) * 15 + Math.random() * 10),
          activity: hr > 85 ? 'Walking' : 'Resting',
          tick: this.tick,
          _timestamp: now,
          _record_id: this.seq
        };

        if (Math.random() < 0.03) {
          rec.heart_rate_bpm = 178;
          rec._anomaly_injected = 'tachycardia';
        }
        return rec;
      }

      default:
        return { tick: this.tick, value: Math.random() * 100, _timestamp: now, _record_id: this.seq };
    }
  }
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return 'http://localhost:8000';
  const isHttps = window.location.protocol === 'https:';
  const host = window.location.port === '5173'
    ? `${window.location.hostname}:8000`
    : (window.location.host || 'localhost:8000');
  return `${isHttps ? 'https' : 'http'}://${host}`;
}

export function getWsBaseUrl(): string {
  if (typeof window === 'undefined') return 'ws://localhost:8000';
  const isHttps = window.location.protocol === 'https:';
  const host = window.location.port === '5173'
    ? `${window.location.hostname}:8000`
    : (window.location.host || 'localhost:8000');
  return `${isHttps ? 'wss' : 'ws'}://${host}`;
}

// Master Stream Service bridging Python WebSocket and Browser Simulation
class StreamService {
  private ws: WebSocket | null = null;
  private isConnecting = false;
  private engine = new ClientGeneratorEngine();
  private mode: StreamModeId = 'market';
  private modes: StreamModeId[] = ['market'];
  private url = 'generator://market';
  private interval = 1.0;
  private isPaused = true; // Starts in Standby - starts only when user clicks Start
  private timer: any = null;
  private backendOnline = false;

  private listeners: ((record: StreamRecord, isBackend: boolean) => void)[] = [];
  private statusListeners: ((online: boolean, mode: StreamModeId, modes: StreamModeId[], url: string, isPaused: boolean) => void)[] = [];
  private outboundListeners: ((jobs: OutboundJobsMap) => void)[] = [];
  private shaperListeners: ((shapers: ShaperMap) => void)[] = [];

  constructor() {
    this.connectWebSocket();
  }

  public subscribe(fn: (record: StreamRecord, isBackend: boolean) => void) {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter(l => l !== fn);
    };
  }

  public onStatusChange(fn: (online: boolean, mode: StreamModeId, modes: StreamModeId[], url: string, isPaused: boolean) => void) {
    this.statusListeners.push(fn);
    return () => {
      this.statusListeners = this.statusListeners.filter(l => l !== fn);
    };
  }

  public onOutboundStatus(fn: (jobs: OutboundJobsMap) => void) {
    this.outboundListeners.push(fn);
    return () => {
      this.outboundListeners = this.outboundListeners.filter(l => l !== fn);
    };
  }

  public onShaperChange(fn: (shapers: ShaperMap) => void) {
    this.shaperListeners.push(fn);
    return () => {
      this.shaperListeners = this.shaperListeners.filter(l => l !== fn);
    };
  }

  private notifyStatus() {
    this.statusListeners.forEach(fn => fn(this.backendOnline, this.mode, this.modes, this.url, this.isPaused));
  }

  private connectWebSocket() {
    if (this.isConnecting || (this.ws && this.ws.readyState === WebSocket.OPEN)) return;
    this.isConnecting = true;

    try {
      const wsUrl = `${getWsBaseUrl()}/ws`;
      const socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        this.backendOnline = true;
        this.isConnecting = false;
        this.ws = socket;
        this.stopClientTimer(); // Hand off to backend streaming
        this.notifyStatus();
        console.log('[StreamService] Connected to live Python backend server via WebSocket');
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'record' && payload.data) {
            this.listeners.forEach(fn => fn(payload.data, true));
          } else if (payload.type === 'handshake') {
            if (payload.mode) this.mode = payload.mode;
            if (Array.isArray(payload.modes) && payload.modes.length > 0) {
              this.modes = payload.modes;
            } else if (payload.mode && payload.mode !== 'custom') {
              this.modes = String(payload.mode).split(',').filter(Boolean) as StreamModeId[];
            }
            if (payload.url) this.url = payload.url;
            if (payload.interval) this.interval = payload.interval;
            if (typeof payload.is_paused === 'boolean') this.isPaused = payload.is_paused;
            if (payload.outgoing_shapers) {
              this.shaperListeners.forEach(fn => fn(payload.outgoing_shapers));
            } else if (payload.outgoing_shaper) {
              this.shaperListeners.forEach(fn => fn({ default: payload.outgoing_shaper }));
            }
            if (payload.outbound_jobs) {
              this.outboundListeners.forEach(fn => fn(payload.outbound_jobs));
            } else if (payload.outbound_status) {
              this.outboundListeners.forEach(fn => fn({ default: payload.outbound_status }));
            }
            this.notifyStatus();
          } else if (payload.type === 'control_state') {
            if (typeof payload.is_paused === 'boolean') {
              this.isPaused = payload.is_paused;
            }
            if (Array.isArray(payload.modes)) {
              this.modes = payload.modes;
            }
            this.notifyStatus();
          } else if (payload.type === 'outbound_status') {
            if (payload.jobs) {
              this.outboundListeners.forEach(fn => fn(payload.jobs));
            } else if (payload.data) {
              const jid = payload.job_id || payload.data.job_id || 'default';
              this.outboundListeners.forEach(fn => fn({ [jid]: payload.data }));
            }
          } else if (payload.type === 'shaper_state') {
            if (payload.shapers) {
              this.shaperListeners.forEach(fn => fn(payload.shapers));
            } else if (payload.data) {
              this.shaperListeners.forEach(fn => fn({ [payload.mode || 'default']: payload.data }));
            }
          }
        } catch (err) {
          console.error('[StreamService] Failed to parse message:', err);
        }
      };

      socket.onclose = () => {
        this.backendOnline = false;
        this.isConnecting = false;
        this.ws = null;
        this.notifyStatus();
        if (!this.isPaused) this.ensureClientTimer();
        setTimeout(() => this.connectWebSocket(), 3000);
      };

      socket.onerror = () => {
        this.backendOnline = false;
        this.isConnecting = false;
        this.notifyStatus();
        if (!this.isPaused) this.ensureClientTimer();
      };
    } catch (e) {
      this.backendOnline = false;
      this.isConnecting = false;
      if (!this.isPaused) this.ensureClientTimer();
    }
  }

  private ensureClientTimer() {
    if (this.timer || this.isPaused) return;
    this.timer = setInterval(() => {
      if (!this.isPaused) {
        const rec = this.engine.nextRecord();
        this.listeners.forEach(fn => fn(rec, false));
      }
    }, this.interval * 1000);
  }

  private stopClientTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public setMode(mode: StreamModeId, autoStart = false) {
    this.setModes([mode], autoStart);
  }

  public setModes(modes: StreamModeId[], autoStart = false) {
    const clean: StreamModeId[] = (modes.length > 0 ? modes : (['market'] as StreamModeId[])).filter((m, i, a) => a.indexOf(m) === i);
    this.modes = clean;
    this.mode = clean.length === 1 ? clean[0] : (clean.join(',') as StreamModeId);
    this.url = `generator://${clean.join(',')}`;
    this.engine.setModes(clean);

    if (!autoStart) {
      this.isPaused = true;
      this.stopClientTimer();
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        action: 'set_modes',
        modes: clean,
        interval: this.interval,
        auto_start: autoStart
      }));
    }
    this.notifyStatus();
  }

  public setSourceUrl(url: string, autoStart = false) {
    this.url = url;
    if (url.startsWith('generator://')) {
      const raw = url.replace('generator://', '').trim();
      const parts = raw.split(',').map(s => s.trim()).filter(Boolean) as StreamModeId[];
      this.modes = parts.length > 0 ? parts : ['market'];
      this.mode = this.modes.length === 1 ? this.modes[0] : (this.modes.join(',') as StreamModeId);
      this.engine.setModes(this.modes);
    } else {
      this.mode = 'custom';
      this.modes = [];
    }

    if (!autoStart) {
      this.isPaused = true;
      this.stopClientTimer();
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        action: 'set_source',
        url,
        interval: this.interval,
        auto_start: autoStart
      }));
    }
    this.notifyStatus();
  }

  public setInterval(sec: number) {
    this.interval = Math.max(0.01, minSec(sec));
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'set_interval', interval: this.interval }));
    }
    if (!this.backendOnline && !this.isPaused) {
      this.stopClientTimer();
      this.ensureClientTimer();
    }
    this.notifyStatus();
  }

  public start() {
    this.resume();
  }

  public stop() {
    this.pause();
  }

  public pause() {
    this.isPaused = true;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'pause' }));
    }
    this.stopClientTimer();
    this.notifyStatus();
  }

  public resume() {
    this.isPaused = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'resume' }));
    }
    if (!this.backendOnline) {
      this.ensureClientTimer();
    }
    this.notifyStatus();
  }

  public togglePause() {
    if (this.isPaused) this.resume();
    else this.pause();
  }

  public step() {
    if (this.backendOnline && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'step' }));
    } else {
      const rec = this.engine.nextRecord();
      this.listeners.forEach(fn => fn(rec, false));
    }
  }

  public getMode(): StreamModeId {
    return this.mode;
  }

  public getModes(): StreamModeId[] {
    return this.modes;
  }

  public getUrl(): string {
    return this.url;
  }

  public getInterval(): number {
    return this.interval;
  }

  public isStreamPaused(): boolean {
    return this.isPaused;
  }

  public isBackendActive(): boolean {
    return this.backendOnline;
  }

  // ── Outgoing Shaper & Outbound Load APIs ─────────────────────────────
  public async fetchShaper(mode?: string): Promise<{ shaper: OutgoingShaperConfig; shapers: ShaperMap; rate_limiter_buckets: Record<string, number> }> {
    const q = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    const res = await fetch(`${getApiBaseUrl()}/api/outgoing/shaper${q}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  public async updateShaper(patch: Partial<OutgoingShaperConfig>, mode?: string): Promise<ShaperMap> {
    const res = await fetch(`${getApiBaseUrl()}/api/outgoing/shaper`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...patch, ...(mode ? { mode } : {}) }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.shapers || { [mode || 'default']: json.shaper };
  }

  public async resetShaperLimiter(): Promise<void> {
    await fetch(`${getApiBaseUrl()}/api/outgoing/shaper/reset_limiter`, { method: 'POST' });
  }

  public async fetchOutboundJobs(): Promise<{ jobs: OutboundJobsMap; any_running: boolean; running_count: number }> {
    const res = await fetch(`${getApiBaseUrl()}/api/outbound/status`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  public async startOutbound(config: OutboundPushConfig): Promise<{ job_id: string; data: OutboundStatus; jobs: OutboundJobsMap }> {
    const res = await fetch(`${getApiBaseUrl()}/api/outbound/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
    return json;
  }

  public async stopOutbound(jobId?: string): Promise<{ jobs: OutboundJobsMap }> {
    const res = await fetch(`${getApiBaseUrl()}/api/outbound/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jobId ? { job_id: jobId } : {}),
    });
    return res.json();
  }

  public async resetOutbound(jobId?: string): Promise<{ jobs: OutboundJobsMap }> {
    const res = await fetch(`${getApiBaseUrl()}/api/outbound/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jobId ? { job_id: jobId } : {}),
    });
    return res.json();
  }

  public createLaneEngine(mode: StreamModeId) {
    const eng = new ClientGeneratorEngine();
    eng.setMode(mode);
    return eng;
  }
}

function minSec(sec: number): number {
  return Math.min(10.0, sec);
}

export const streamService = new StreamService();

// ─── Persistent Multi-Source Independent Lanes Manager ────────────────────────
// Lives outside React components so switching tabs NEVER pauses or resets running streams.
class MultiLaneService {
  private lanes: Record<string, LaneState> = {};
  private connections: Record<string, { ws?: WebSocket; timer?: any; engine: ClientGeneratorEngine }> = {};
  private listeners: ((lanes: Record<string, LaneState>) => void)[] = [];
  private anomalyListeners: ((ev: AnomalyEvent) => void)[] = [];
  private backendOnline = false;

  public subscribe(fn: (lanes: Record<string, LaneState>) => void) {
    this.listeners.push(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners = this.listeners.filter(l => l !== fn);
    };
  }

  public onAnomaly(fn: (ev: AnomalyEvent) => void) {
    this.anomalyListeners.push(fn);
    return () => {
      this.anomalyListeners = this.anomalyListeners.filter(l => l !== fn);
    };
  }

  public getSnapshot(): Record<string, LaneState> {
    const copy: Record<string, LaneState> = {};
    for (const [k, v] of Object.entries(this.lanes)) {
      copy[k] = { ...v, records: [...v.records] };
    }
    return copy;
  }

  private notify() {
    const snap = this.getSnapshot();
    this.listeners.forEach(fn => fn(snap));
  }

  public setBackendOnline(online: boolean) {
    if (this.backendOnline === online) return;
    this.backendOnline = online;
    for (const lane of Object.values(this.lanes)) {
      if (!lane.isPaused) {
        this.reconnectLane(lane.mode);
      }
    }
  }

  public syncActiveModes(modes: StreamModeId[], backendOnline: boolean) {
    this.backendOnline = backendOnline;
    const valid = modes.filter((m): m is Exclude<StreamModeId, 'custom'> => Boolean(m && m !== 'custom'));

    // Stop & remove lanes no longer active (except if switching back to 1 mode, keep or stop cleanly)
    for (const existing of Object.keys(this.lanes)) {
      if (!(valid as string[]).includes(existing)) {
        this.stopConnection(existing);
        delete this.lanes[existing];
        delete this.connections[existing];
      }
    }

    // Create lanes for newly added modes without touching already running lanes!
    for (const m of valid) {
      if (!this.lanes[m]) {
        this.lanes[m] = {
          mode: m,
          isPaused: true,
          interval: 1.0,
          records: [],
          totalCount: 0,
          anomalyCount: 0,
        };
        const eng = new ClientGeneratorEngine();
        eng.setMode(m);
        this.connections[m] = { engine: eng };
      }
    }
    this.notify();
  }

  private stopConnection(mode: string) {
    const conn = this.connections[mode];
    if (!conn) return;
    if (conn.ws) {
      conn.ws.onclose = null;
      conn.ws.onerror = null;
      conn.ws.close();
      conn.ws = undefined;
    }
    if (conn.timer) {
      clearInterval(conn.timer);
      conn.timer = undefined;
    }
  }

  private pushRecord(mode: StreamModeId, rec: StreamRecord) {
    const lane = this.lanes[mode];
    if (!lane) return;
    lane.totalCount += 1;
    const enriched: StreamRecord = {
      ...rec,
      _source_mode: rec._source_mode || mode,
      _record_id: rec._record_id || lane.totalCount,
      _timestamp: rec._timestamp || Date.now() / 1000,
    };
    const isAnomaly = !!enriched._anomaly_injected || enriched.status === 'CRITICAL' || enriched.threat_level === 'CRITICAL';
    if (isAnomaly) {
      lane.anomalyCount += 1;
      const ev: AnomalyEvent = {
        id: `ANOM_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: enriched._timestamp || Date.now() / 1000,
        type: enriched._anomaly_injected || enriched.threat_type || 'deviation_alert',
        severity: (enriched.status === 'CRITICAL' || enriched.threat_level === 'CRITICAL') ? 'CRITICAL' : 'WARNING',
        recordId: enriched._record_id || lane.totalCount,
        mode,
        message: `[${mode}] ${enriched._anomaly_injected || enriched.threat_type || 'Metric spike'}`,
        record: enriched,
      };
      this.anomalyListeners.forEach(fn => fn(ev));
    }
    lane.records = [...lane.records, enriched].slice(-300);
    this.notify();
  }

  private reconnectLane(mode: StreamModeId) {
    const lane = this.lanes[mode];
    const conn = this.connections[mode];
    if (!lane || !conn) return;
    this.stopConnection(mode);
    if (lane.isPaused) return;

    if (this.backendOnline) {
      try {
        const ws = new WebSocket(`${getWsBaseUrl()}/ws/feed?mode=${encodeURIComponent(mode)}&interval=${lane.interval}&apply_shaper=false`);
        conn.ws = ws;
        ws.onmessage = (ev) => {
          try {
            const parsed = JSON.parse(ev.data);
            const rec = parsed.data || parsed;
            if (rec) this.pushRecord(mode, rec);
          } catch {
            // ignore
          }
        };
        ws.onerror = () => {
          this.stopConnection(mode);
          if (!lane.isPaused) {
            conn.timer = setInterval(() => {
              if (!lane.isPaused) this.pushRecord(mode, conn.engine.nextRecord());
            }, lane.interval * 1000);
          }
        };
        return;
      } catch {
        // fallback below
      }
    }

    conn.timer = setInterval(() => {
      if (!lane.isPaused) this.pushRecord(mode, conn.engine.nextRecord());
    }, lane.interval * 1000);
  }

  public startLane(mode: StreamModeId) {
    const lane = this.lanes[mode];
    if (!lane) return;
    lane.isPaused = false;
    this.reconnectLane(mode);
    this.notify();
  }

  public pauseLane(mode: StreamModeId) {
    const lane = this.lanes[mode];
    if (!lane) return;
    lane.isPaused = true;
    this.stopConnection(mode);
    this.notify();
  }

  public toggleLane(mode: StreamModeId) {
    const lane = this.lanes[mode];
    if (!lane) return;
    if (lane.isPaused) this.startLane(mode);
    else this.pauseLane(mode);
  }

  public setLaneInterval(mode: StreamModeId, sec: number) {
    const lane = this.lanes[mode];
    if (!lane) return;
    lane.interval = Math.max(0.05, Math.min(10.0, sec));
    if (!lane.isPaused) {
      this.reconnectLane(mode);
    }
    this.notify();
  }

  public async stepLane(mode: StreamModeId) {
    const lane = this.lanes[mode];
    const conn = this.connections[mode];
    if (!lane || !conn) return;
    if (this.backendOnline) {
      try {
        const res = await fetch(`${getApiBaseUrl()}/api/record?mode=${encodeURIComponent(mode)}&apply_shaper=false`);
        if (res.ok) {
          const rec = await res.json();
          this.pushRecord(mode, rec);
          return;
        }
      } catch {
        // fallback
      }
    }
    this.pushRecord(mode, conn.engine.nextRecord());
  }

  public clearLane(mode: StreamModeId) {
    const lane = this.lanes[mode];
    if (!lane) return;
    lane.records = [];
    lane.totalCount = 0;
    lane.anomalyCount = 0;
    this.notify();
  }

  public startAll(modes: StreamModeId[]) {
    modes.forEach(m => this.startLane(m));
  }

  public pauseAll(modes: StreamModeId[]) {
    modes.forEach(m => this.pauseLane(m));
  }

  public clearAll(modes: StreamModeId[]) {
    modes.forEach(m => this.clearLane(m));
  }

  public anyRunning(): boolean {
    return Object.values(this.lanes).some(l => !l.isPaused);
  }
}

export const multiLaneService = new MultiLaneService();

export interface ExternalUrlOptions {
  count?: number;
  grouped?: boolean;
  burstSize?: number;
  delayMs?: number;
  jitterMs?: number;
  rateLimitRpm?: number;
  failRatePct?: number;
  synthetic?: boolean;
}

export function getExternalStreamUrl(
  modeOrModes: string | string[] = 'market',
  protocol: 'sse' | 'ws' | 'rest' = 'sse',
  interval: number = 1.0,
  opts: ExternalUrlOptions = {}
): string {
  const modeList = Array.isArray(modeOrModes)
    ? modeOrModes.filter(Boolean)
    : String(modeOrModes || 'market').split(',').map(s => s.trim()).filter(Boolean);
  const cleanModes = modeList.length > 0 && modeList[0] !== 'custom' ? modeList : ['market'];
  const isMulti = cleanModes.length > 1;
  const joined = cleanModes.join(',');

  const httpBase = getApiBaseUrl();
  const wsBase = getWsBaseUrl();

  const params = new URLSearchParams();
  if (protocol === 'rest') {
    params.set('count', String(opts.count ?? 10));
    if (opts.grouped) params.set('grouped', 'true');
    if (opts.delayMs && opts.delayMs > 0) params.set('delay_ms', String(opts.delayMs));
    if (opts.jitterMs && opts.jitterMs > 0) params.set('jitter_ms', String(opts.jitterMs));
    if (opts.rateLimitRpm && opts.rateLimitRpm > 0) params.set('rate_limit_rpm', String(opts.rateLimitRpm));
    if (opts.failRatePct && opts.failRatePct > 0) params.set('fail_rate_pct', String(opts.failRatePct));
    if (opts.synthetic) params.set('synthetic', 'true');
    return `${httpBase}/api/mock/${joined}?${params.toString()}`;
  }

  if (isMulti) {
    params.set('modes', joined);
  } else {
    params.set('mode', joined);
  }
  params.set('interval', String(interval));
  if (opts.burstSize && opts.burstSize > 1) params.set('burst_size', String(opts.burstSize));
  if (opts.delayMs && opts.delayMs > 0) params.set('delay_ms', String(opts.delayMs));
  if (opts.jitterMs && opts.jitterMs > 0) params.set('jitter_ms', String(opts.jitterMs));
  if (protocol === 'sse' && opts.synthetic) params.set('auto_start', 'true');

  if (protocol === 'sse') {
    return `${httpBase}/api/stream/sse?${params.toString()}`;
  }
  return `${wsBase}/ws/feed?${params.toString()}`;
}
