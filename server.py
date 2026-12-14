"""
Live Data Source Streaming Server
FastAPI + WebSocket hub for data_generator.py and stream_connector.py
"""
import os
import asyncio
import json
import logging
import random
import time
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Dict, Any, List, Set, Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, Body, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
import uvicorn

try:
    import httpx
except ImportError:
    httpx = None

from data_generator import GENERATORS, get_generator, parse_modes
from stream_connector import StreamConnector

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("StreamingServer")

MODES_METADATA = [
    {
        "id": "shopify_orders",
        "name": "Shopify Orders & Webhooks",
        "description": "Live Shopify order lifecycle webhooks with line items, tax, discounts, gateways & fraud risk",
        "category": "Shopify / Commerce",
        "icon": "ShoppingBag",
        "keyMetrics": ["total_price", "subtotal_price", "line_items_count", "processing_ms"],
        "anomalyTypes": ["whale_order", "fraud_risk_order", "chargeback_alert"]
    },
    {
        "id": "shopify_inventory",
        "name": "Shopify Inventory & SKUs",
        "description": "Multi-warehouse SKU stock sync with committed/incoming quantities, margins & stockout alerts",
        "category": "Shopify / Catalog",
        "icon": "Package",
        "keyMetrics": ["available_qty", "committed_qty", "unit_price", "margin_pct", "sync_latency_ms"],
        "anomalyTypes": ["stockout_spike", "oversell_risk", "price_mismatch"]
    },
    {
        "id": "shopify_checkouts",
        "name": "Shopify Checkouts & Refunds",
        "description": "Checkout funnel telemetry tracking cart stage, payment gateway latency, abandonments & refunds",
        "category": "Shopify / Funnel",
        "icon": "CreditCard",
        "keyMetrics": ["cart_value", "items_count", "gateway_latency_ms", "discount_applied"],
        "anomalyTypes": ["gateway_timeout_spike", "checkout_abandon_surge", "high_value_refund"]
    },
    {
        "id": "ecommerce",
        "name": "E-Commerce Live Events",
        "description": "Real-time user event stream with views, carts, orders, revenue & flash surge spikes",
        "category": "Retail & Analytics",
        "icon": "ShoppingCart",
        "keyMetrics": ["price", "quantity", "revenue", "page_load_ms"],
        "anomalyTypes": ["bulk_purchase", "slow_response"]
    },
    {
        "id": "market",
        "name": "Market Simulator",
        "description": "Multi-stock equity ticker stream with bid/ask, volume, RSI, MACD & price shocks",
        "category": "Finance",
        "icon": "TrendingUp",
        "keyMetrics": ["price", "volume", "rsi", "macd", "change_pct"],
        "anomalyTypes": ["price_spike", "price_crash", "volume_surge"]
    },
    {
        "id": "sensors",
        "name": "IoT Sensor Grid",
        "description": "Industrial telemetry network monitoring temperature, humidity, pressure & vibration",
        "category": "Industrial IoT",
        "icon": "Cpu",
        "keyMetrics": ["value", "battery_pct", "signal_dbm", "status"],
        "anomalyTypes": ["temp_extreme", "vibration_spike", "sensor_drift"]
    },
    {
        "id": "ipl",
        "name": "IPL Live Cricket",
        "description": "Ball-by-ball match simulation with over timelines, batsman/bowler stats & win odds",
        "category": "Sports Telemetry",
        "icon": "Activity",
        "keyMetrics": ["runs", "total_runs", "wickets", "run_rate", "win_probability"],
        "anomalyTypes": ["extreme_pace"]
    },
    {
        "id": "weather",
        "name": "Weather Station Network",
        "description": "Multi-city meteorological sensor grid with temperature, humidity, wind & AQI",
        "category": "Meteorology",
        "icon": "CloudRain",
        "keyMetrics": ["temp_c", "humidity", "pressure", "wind_speed", "aqi"],
        "anomalyTypes": ["temp_spike", "pressure_drop", "aqi_hazardous"]
    },
    {
        "id": "social",
        "name": "Social Media Stream",
        "description": "Viral social feed with engagement metrics, sentiment scoring & trending tags",
        "category": "Social Intelligence",
        "icon": "Share2",
        "keyMetrics": ["likes", "reposts", "comments", "sentiment_score", "engagement_rate"],
        "anomalyTypes": ["viral_explosion", "toxic_spike"]
    },
    {
        "id": "network",
        "name": "Network Traffic Monitor",
        "description": "Live packet flow monitor with throughput, latency jitter, and cyber threat detection",
        "category": "Cybersecurity",
        "icon": "ShieldAlert",
        "keyMetrics": ["bytes_sent", "packets", "latency_ms", "packet_loss_pct", "threat_level"],
        "anomalyTypes": ["ddos_attack", "port_scan", "brute_force", "data_exfiltration"]
    },
    {
        "id": "health",
        "name": "Biometric Health Tracker",
        "description": "Wearable vitals telemetry tracking ECG pulse, SpO2, BP, calories & cardiac anomalies",
        "category": "Healthcare Telemetry",
        "icon": "HeartPulse",
        "keyMetrics": ["heart_rate_bpm", "spo2_pct", "bp_systolic", "body_temp_c", "stress_level"],
        "anomalyTypes": ["tachycardia", "bradycardia", "spo2_drop"]
    },
]

# In-memory rolling buffer for snapshots & per-lane live stream buffers
MEMORY_BUFFER_SIZE = 5000
recent_records: List[Dict[str, Any]] = []
lane_buffers: Dict[str, List[Dict[str, Any]]] = {}
lane_active: Dict[str, bool] = {}
lane_seq_counters: Dict[str, int] = {}
lane_sse_subscribers: Dict[str, Set[asyncio.Queue]] = {}


def _normalize_record(mode_id: str, rec: Dict[str, Any]) -> Dict[str, Any]:
    """Attach standard ISO `timestamp` alongside `_timestamp` and `_source_mode`."""
    out = dict(rec)
    ts = out.get("_timestamp")
    try:
        ts_num = float(ts) if ts is not None else time.time()
    except (TypeError, ValueError):
        ts_num = time.time()
    out["_timestamp"] = ts_num
    if not out.get("timestamp"):
        out["timestamp"] = datetime.fromtimestamp(ts_num, tz=timezone.utc).isoformat()
    out["_source_mode"] = out.get("_source_mode", mode_id)
    return out


def _record_lane_event(mode_id: str, rec: Dict[str, Any]) -> Dict[str, Any]:
    """Append a live generated record into per-lane and global rolling buffers."""
    lane_seq_counters[mode_id] = lane_seq_counters.get(mode_id, 0) + 1
    normalized = _normalize_record(mode_id, rec)
    if normalized.get("_record_id") is None:
        normalized["_record_id"] = lane_seq_counters[mode_id]

    buf = lane_buffers.setdefault(mode_id, [])
    buf.append(normalized)
    if len(buf) > MEMORY_BUFFER_SIZE:
        del buf[:-MEMORY_BUFFER_SIZE]

    recent_records.append(normalized)
    if len(recent_records) > MEMORY_BUFFER_SIZE:
        del recent_records[:-MEMORY_BUFFER_SIZE]

    for q in list(lane_sse_subscribers.get(mode_id, set())):
        try:
            q.put_nowait(normalized)
        except asyncio.QueueFull:
            pass
    return normalized


def _parse_since_ts(since_raw: Optional[str]) -> Optional[float]:
    if not since_raw or not str(since_raw).strip():
        return None
    s = str(since_raw).strip()
    try:
        num = float(s)
        return num / 1000.0 if num > 100_000_000_000 else num
    except ValueError:
        pass
    try:
        iso = s[:-1] + "+00:00" if s.endswith("Z") else s
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp()
    except Exception:
        return None


def _filter_lane_records(selected_modes: List[str], since_ts: Optional[float], limit: int) -> List[Dict[str, Any]]:
    combined: List[Dict[str, Any]] = []
    for m in selected_modes:
        if m in lane_buffers:
            combined.extend(lane_buffers[m])
        else:
            combined.extend([r for r in recent_records if r.get("_source_mode") == m])
    if since_ts is not None:
        combined = [r for r in combined if float(r.get("_timestamp") or 0) >= since_ts]
    combined.sort(key=lambda r: float(r.get("_timestamp") or 0))
    return combined if limit <= 0 else combined[-limit:]
global_stats = {
    "total_records": 0,
    "anomalies_detected": 0,
    "start_time": time.time(),
    "current_mode": "market",
    "current_modes": ["market"],
}

# Outgoing Stream / MockAPI Shaping & Rate-Limit Simulator Config (per-datasource + default)
def _default_shaper() -> Dict[str, Any]:
    return {
        "enabled": False,
        "profile": "normal",
        "interval": 1.0,
        "burst_size": 1,
        "delay_ms": 0,
        "jitter_ms": 0,
        "rate_limit_rpm": 0,
        "fail_rate_pct": 0.0,
    }


outgoing_shaper: Dict[str, Any] = _default_shaper()
outgoing_shapers: Dict[str, Dict[str, Any]] = {"default": outgoing_shaper}


def get_shaper_for_mode(mode_key: Optional[str] = None) -> Dict[str, Any]:
    if mode_key and mode_key in outgoing_shapers:
        return outgoing_shapers[mode_key]
    return outgoing_shapers["default"]


class SlidingWindowRateLimiter:
    """In-memory 60-second sliding-window rate limiter for testing client 429 handling."""

    def __init__(self):
        self._buckets: Dict[str, deque] = {}

    def check(self, bucket: str, limit_rpm: int) -> tuple[bool, int, int]:
        if limit_rpm <= 0:
            return True, -1, 0
        now = time.time()
        window_start = now - 60.0
        q = self._buckets.setdefault(bucket, deque())
        while q and q[0] <= window_start:
            q.popleft()
        if len(q) >= limit_rpm:
            oldest = q[0]
            retry_after = max(1, int(oldest + 60.0 - now) + 1)
            return False, 0, retry_after
        q.append(now)
        remaining = max(0, limit_rpm - len(q))
        reset_after = max(1, int(q[0] + 60.0 - now) + 1) if q else 60
        return True, remaining, reset_after

    def reset(self):
        self._buckets.clear()

    def stats(self) -> Dict[str, int]:
        now = time.time()
        window_start = now - 60.0
        active = {}
        for k, q in list(self._buckets.items()):
            while q and q[0] <= window_start:
                q.popleft()
            if q:
                active[k] = len(q)
        return active


rate_limiter = SlidingWindowRateLimiter()
sink_limiter = SlidingWindowRateLimiter()


def resolve_modes(mode: Optional[str] = None, modes: Optional[str] = None, fallback: Optional[List[str]] = None) -> List[str]:
    """Resolve single `mode` or comma-separated `modes` query params into valid generator IDs."""
    spec = modes if (modes and modes.strip()) else mode
    if not spec or not str(spec).strip():
        return list(fallback or stream_worker.modes or ["market"])
    return parse_modes(str(spec))


def effective_shaping(
    interval: Optional[float] = None,
    burst_size: Optional[int] = None,
    delay_ms: Optional[int] = None,
    jitter_ms: Optional[int] = None,
    rate_limit_rpm: Optional[int] = None,
    fail_rate_pct: Optional[float] = None,
    apply_shaper: bool = True,
    mode_key: Optional[str] = None,
) -> Dict[str, Any]:
    """Compute effective outgoing shaping parameters from query overrides and per-mode/global shaper config."""
    active_shaper = get_shaper_for_mode(mode_key)
    use_global = apply_shaper and bool(active_shaper.get("enabled"))
    eff_interval = (
        float(interval)
        if interval is not None
        else (float(active_shaper["interval"]) if use_global else stream_worker.interval)
    )
    eff_interval = max(0.01, min(10.0, eff_interval))

    eff_burst = int(burst_size) if burst_size is not None else (int(active_shaper["burst_size"]) if use_global else 1)
    eff_burst = max(1, min(100, eff_burst))

    eff_delay = int(delay_ms) if delay_ms is not None else (int(active_shaper["delay_ms"]) if use_global else 0)
    eff_delay = max(0, min(10000, eff_delay))

    eff_jitter = int(jitter_ms) if jitter_ms is not None else (int(active_shaper["jitter_ms"]) if use_global else 0)
    eff_jitter = max(0, min(5000, eff_jitter))

    eff_rpm = int(rate_limit_rpm) if rate_limit_rpm is not None else (int(active_shaper["rate_limit_rpm"]) if use_global else 0)
    eff_rpm = max(0, min(10000, eff_rpm))

    eff_fail = float(fail_rate_pct) if fail_rate_pct is not None else (float(active_shaper["fail_rate_pct"]) if use_global else 0.0)
    eff_fail = max(0.0, min(100.0, eff_fail))

    return {
        "interval": eff_interval,
        "burst_size": eff_burst,
        "delay_ms": eff_delay,
        "jitter_ms": eff_jitter,
        "rate_limit_rpm": eff_rpm,
        "fail_rate_pct": eff_fail,
    }


async def apply_throttle_delay(delay_ms: int, jitter_ms: int):
    total_ms = delay_ms + (random.randint(0, jitter_ms) if jitter_ms > 0 else 0)
    if total_ms > 0:
        await asyncio.sleep(total_ms / 1000.0)


def check_rest_rate_limit(bucket: str, rpm: int, fail_pct: float) -> Optional[JSONResponse]:
    """Return an HTTP 429 JSONResponse if rate limit or chaos fail rate triggers."""
    if fail_pct > 0 and random.random() * 100.0 < fail_pct:
        retry_s = random.randint(1, 5)
        return JSONResponse(
            status_code=429,
            content={
                "error": "simulated_rate_limit",
                "message": "Simulated 429 Too Many Requests for client retry/throttling testing.",
                "retry_after": retry_s,
            },
            headers={
                "Retry-After": str(retry_s),
                "X-RateLimit-Limit": str(rpm or 60),
                "X-RateLimit-Remaining": "0",
            },
        )
    if rpm > 0:
        allowed, remaining, reset_s = rate_limiter.check(bucket, rpm)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "error": "rate_limit_exceeded",
                    "message": f"Rate limit of {rpm} requests/min exceeded. Retry after {reset_s}s.",
                    "limit_rpm": rpm,
                    "retry_after": reset_s,
                },
                headers={
                    "Retry-After": str(reset_s),
                    "X-RateLimit-Limit": str(rpm),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(int(time.time()) + reset_s),
                },
            )
    return None


class ConnectionManager:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        logger.info(f"WebSocket client connected. Total active: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)
        logger.info(f"WebSocket client disconnected. Total active: {len(self.active_connections)}")

    async def broadcast(self, message: Dict[str, Any]):
        dead = []
        payload = json.dumps(message)
        for connection in list(self.active_connections):
            try:
                await connection.send_text(payload)
            except Exception:
                dead.append(connection)
        for d in dead:
            self.disconnect(d)


manager = ConnectionManager()


# Global background streaming loop
class GlobalStreamWorker:
    def __init__(self):
        self.mode = "market"
        self.modes: List[str] = ["market"]
        self.url = "generator://market"
        self.interval = 1.0
        self.is_paused = True  # Starts in Standby - starts only when user clicks Start
        self.connector: Optional[StreamConnector] = None
        self.task: Optional[asyncio.Task] = None
        self._source_version = 0

    async def start(self):
        self.task = asyncio.create_task(self._run_loop())

    async def set_source(self, url: str, interval: float = None, auto_start: bool = False):
        self.url = url
        if interval is not None:
            self.interval = max(0.01, min(10.0, float(interval)))
        if url.startswith("generator://"):
            parsed = parse_modes(url)
            self.modes = parsed
            self.mode = ",".join(parsed) if len(parsed) > 1 else parsed[0]
            global_stats["current_mode"] = self.mode
            global_stats["current_modes"] = parsed
        else:
            self.mode = "custom"
            self.modes = []
            global_stats["current_mode"] = url
            global_stats["current_modes"] = []

        if not auto_start:
            self.is_paused = True  # Hold in standby until user clicks start

        self._source_version += 1
        if self.connector:
            self.connector.stop()

        logger.info(f"Stream source changed to: {self.url} (modes={self.modes}, interval={self.interval}s, paused={self.is_paused})")

    async def set_modes(self, modes: List[str], interval: float = None, auto_start: bool = False):
        valid = [m for m in modes if m in GENERATORS]
        if not valid:
            valid = ["market"]
        # Deduplicate preserving order
        dedup = list(dict.fromkeys(valid))
        url = f"generator://{','.join(dedup)}"
        await self.set_source(url, interval=interval, auto_start=auto_start)

    async def set_interval(self, interval: float):
        self.interval = max(0.01, min(10.0, float(interval)))
        if self.connector:
            self.connector.stream_interval = self.interval
        if self.url.startswith("generator://"):
            self._source_version += 1
            if self.connector:
                self.connector.stop()

    async def step_once(self):
        """Generate and broadcast a single record immediately (works in single or multi-source)."""
        step_modes = self.modes if self.modes else ["market"]
        chosen = step_modes[global_stats["total_records"] % len(step_modes)]
        gen = get_generator(chosen, interval=0.01)
        try:
            async for record in gen:
                global_stats["total_records"] += 1
                record["_record_id"] = global_stats["total_records"]
                record["_source_mode"] = record.get("_source_mode", chosen)
                if record.get("_anomaly_injected") or record.get("threat_level") in ("HIGH", "CRITICAL"):
                    global_stats["anomalies_detected"] += 1
                recent_records.append(record)
                if len(recent_records) > MEMORY_BUFFER_SIZE:
                    recent_records.pop(0)
                await manager.broadcast({
                    "type": "record",
                    "data": record,
                    "meta": {
                        "mode": self.mode,
                        "modes": self.modes,
                        "url": self.url,
                        "interval": self.interval,
                        "total_records": global_stats["total_records"],
                        "anomalies_detected": global_stats["anomalies_detected"],
                    }
                })
                break
        finally:
            aclose = getattr(gen, "aclose", None)
            if callable(aclose):
                try:
                    await aclose()
                except Exception:
                    pass

    async def _run_loop(self):
        while True:
            my_version = self._source_version
            try:
                self.connector = StreamConnector(self.url, stream_interval=self.interval)
                async for record in self.connector.connect():
                    if my_version != self._source_version:
                        break
                    while self.is_paused:
                        if my_version != self._source_version:
                            break
                        await asyncio.sleep(0.1)
                    if my_version != self._source_version:
                        break

                    global_stats["total_records"] += 1
                    if record.get("_anomaly_injected") or record.get("threat_level") in ("HIGH", "CRITICAL"):
                        global_stats["anomalies_detected"] += 1

                    recent_records.append(record)
                    if len(recent_records) > MEMORY_BUFFER_SIZE:
                        recent_records.pop(0)

                    await manager.broadcast({
                        "type": "record",
                        "data": record,
                        "meta": {
                            "mode": self.mode,
                            "modes": self.modes,
                            "url": self.url,
                            "interval": self.interval,
                            "total_records": global_stats["total_records"],
                            "anomalies_detected": global_stats["anomalies_detected"],
                        }
                    })

                    if self.connector.stream_interval != self.interval:
                        self.connector.stream_interval = self.interval

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Stream loop exception: {e}")
                await asyncio.sleep(1.0)


stream_worker = GlobalStreamWorker()


# ─── Outbound Push / Webhook Load & Rate-Limit Tester ─────────────────
class OutboundLoadRunner:
    """Pushes live generated payloads to an external website's URL to test throttling & rate limiting."""

    def __init__(self, job_id: str = "default"):
        self.job_id = job_id
        self.running = False
        self.task: Optional[asyncio.Task] = None
        self.config: Dict[str, Any] = {
            "job_id": job_id,
            "target_url": "",
            "method": "POST",
            "modes": [job_id] if job_id in GENERATORS else ["shopify_orders"],
            "pattern": "steady",
            "rate_rps": 10.0,
            "max_rps": 60.0,
            "burst_size": 25,
            "burst_interval_s": 2.0,
            "concurrency": 8,
            "batch_size": 1,
            "total_requests": 100,
            "duration_s": 30.0,
            "timeout_s": 5.0,
            "respect_retry_after": False,
            "headers": {},
        }
        self._reset_metrics()

    def _reset_metrics(self):
        self.started_at: Optional[float] = None
        self.finished_at: Optional[float] = None
        self.stop_reason: str = "idle"
        self.sent_count = 0
        self.completed_count = 0
        self.status_2xx = 0
        self.status_429 = 0
        self.status_4xx_other = 0
        self.status_5xx = 0
        self.network_errors = 0
        self.current_target_rps = 0.0
        self.last_retry_after: Optional[str] = None
        self.throttled_by_retry_after = False
        self.latencies: deque = deque(maxlen=500)
        self.recent_logs: deque = deque(maxlen=60)
        self._pause_until = 0.0

    def get_status(self) -> Dict[str, Any]:
        now = time.time()
        end_ref = self.finished_at if (not self.running and self.finished_at) else now
        elapsed = max(0.0, (end_ref - self.started_at)) if self.started_at else 0.0
        lat_list = list(self.latencies)
        avg_lat = round(sum(lat_list) / len(lat_list), 1) if lat_list else 0.0
        p95_lat = 0.0
        if lat_list:
            s = sorted(lat_list)
            idx = min(len(s) - 1, int(len(s) * 0.95))
            p95_lat = round(s[idx], 1)
        min_lat = round(min(lat_list), 1) if lat_list else 0.0
        max_lat = round(max(lat_list), 1) if lat_list else 0.0
        actual_rps = round(self.completed_count / elapsed, 2) if elapsed > 0.1 else 0.0
        throttled_pct = round((self.status_429 / self.completed_count) * 100, 1) if self.completed_count > 0 else 0.0

        return {
            "job_id": self.job_id,
            "running": self.running,
            "stop_reason": self.stop_reason,
            "config": self.config,
            "started_at": self.started_at,
            "elapsed_s": round(elapsed, 2),
            "sent_count": self.sent_count,
            "completed_count": self.completed_count,
            "status_2xx": self.status_2xx,
            "status_429": self.status_429,
            "status_4xx_other": self.status_4xx_other,
            "status_5xx": self.status_5xx,
            "network_errors": self.network_errors,
            "throttled_pct": throttled_pct,
            "current_target_rps": round(self.current_target_rps, 2),
            "actual_rps": actual_rps,
            "avg_latency_ms": avg_lat,
            "p95_latency_ms": p95_lat,
            "min_latency_ms": min_lat,
            "max_latency_ms": max_lat,
            "last_retry_after": self.last_retry_after,
            "throttled_by_retry_after": self.throttled_by_retry_after,
            "recent_logs": list(self.recent_logs),
        }

    async def start(self, cfg: Dict[str, Any]):
        await self.stop(reason="restarted")
        target_url = str(cfg.get("target_url", "")).strip()
        if not (target_url.startswith("http://") or target_url.startswith("https://")):
            raise ValueError("target_url must start with http:// or https://")

        modes = cfg.get("modes") or ["shopify_orders"]
        if isinstance(modes, str):
            modes = parse_modes(modes)
        else:
            modes = [m for m in modes if m in GENERATORS] or ["shopify_orders"]

        method = str(cfg.get("method", "POST")).upper()
        if method not in {"POST", "PUT", "PATCH", "GET"}:
            method = "POST"

        pattern = str(cfg.get("pattern", "steady")).lower()
        if pattern not in {"steady", "burst", "ramp", "spike"}:
            pattern = "steady"

        self.config = {
            "job_id": self.job_id,
            "target_url": target_url,
            "method": method,
            "modes": list(dict.fromkeys(modes)),
            "pattern": pattern,
            "rate_rps": max(0.2, min(200.0, float(cfg.get("rate_rps", 10.0)))),
            "max_rps": max(1.0, min(300.0, float(cfg.get("max_rps", 60.0)))),
            "burst_size": max(1, min(200, int(cfg.get("burst_size", 25)))),
            "burst_interval_s": max(0.2, min(30.0, float(cfg.get("burst_interval_s", 2.0)))),
            "concurrency": max(1, min(50, int(cfg.get("concurrency", 8)))),
            "batch_size": max(1, min(100, int(cfg.get("batch_size", 1)))),
            "total_requests": max(0, min(10000, int(cfg.get("total_requests", 100)))),
            "duration_s": max(1.0, min(300.0, float(cfg.get("duration_s", 30.0)))),
            "timeout_s": max(0.5, min(30.0, float(cfg.get("timeout_s", 5.0)))),
            "respect_retry_after": bool(cfg.get("respect_retry_after", False)),
            "headers": cfg.get("headers") if isinstance(cfg.get("headers"), dict) else {},
        }

        self._reset_metrics()
        self.running = True
        self.stop_reason = "running"
        self.started_at = time.time()
        self.task = asyncio.create_task(self._run())
        await outbound_manager.broadcast_job(self)

    async def stop(self, reason: str = "stopped_by_user"):
        if self.task and not self.task.done():
            self.running = False
            self.task.cancel()
            try:
                await self.task
            except asyncio.CancelledError:
                pass
        if self.running:
            self.running = False
        if self.started_at and not self.finished_at:
            self.finished_at = time.time()
        if self.stop_reason == "running":
            self.stop_reason = reason
        await outbound_manager.broadcast_job(self)

    def reset(self):
        if not self.running:
            self._reset_metrics()

    async def _run(self):
        if httpx is None:
            self.stop_reason = "error: httpx not installed"
            self.running = False
            self.finished_at = time.time()
            await manager.broadcast({"type": "outbound_status", "data": self.get_status()})
            return

        cfg = self.config
        modes = cfg["modes"]
        gens = {m: get_generator(m, interval=0.0) for m in modes}
        sem = asyncio.Semaphore(cfg["concurrency"])
        in_flight: Set[asyncio.Task] = set()
        mode_idx = 0
        last_broadcast = 0.0

        async def next_payload() -> tuple[str, Any]:
            nonlocal mode_idx
            batch = cfg["batch_size"]
            if batch == 1:
                m = modes[mode_idx % len(modes)]
                mode_idx += 1
                rec = await gens[m].__anext__()
                return m, rec
            items = []
            used_modes = []
            for _ in range(batch):
                m = modes[mode_idx % len(modes)]
                mode_idx += 1
                rec = await gens[m].__anext__()
                items.append(rec)
                if m not in used_modes:
                    used_modes.append(m)
            return ",".join(used_modes), {"source_modes": used_modes, "count": len(items), "records": items}

        async def send_one(client: "httpx.AsyncClient", seq: int, src_mode: str, payload: Any):
            async with sem:
                t0 = time.perf_counter()
                status_code = 0
                retry_after = None
                rl_remaining = None
                err_msg = None
                body_preview = ""
                try:
                    req_headers = {
                        "Content-Type": "application/json",
                        "X-DataSource-Mode": src_mode,
                        "X-Request-Seq": str(seq),
                        **{str(k): str(v) for k, v in cfg["headers"].items()},
                    }
                    if cfg["method"] == "GET":
                        resp = await client.get(cfg["target_url"], headers=req_headers)
                    else:
                        resp = await client.request(cfg["method"], cfg["target_url"], json=payload, headers=req_headers)
                    status_code = resp.status_code
                    retry_after = resp.headers.get("retry-after") or resp.headers.get("Retry-After")
                    rl_remaining = resp.headers.get("x-ratelimit-remaining") or resp.headers.get("X-RateLimit-Remaining")
                    body_preview = (resp.text or "")[:140]
                except Exception as exc:
                    err_msg = str(exc)[:120]

                lat_ms = round((time.perf_counter() - t0) * 1000.0, 1)
                self.completed_count += 1
                self.latencies.append(lat_ms)

                if err_msg:
                    self.network_errors += 1
                elif 200 <= status_code < 300:
                    self.status_2xx += 1
                elif status_code == 429:
                    self.status_429 += 1
                    if retry_after:
                        self.last_retry_after = retry_after
                        if cfg["respect_retry_after"]:
                            try:
                                wait_s = max(0.2, min(15.0, float(retry_after)))
                                self._pause_until = max(self._pause_until, time.time() + wait_s)
                                self.throttled_by_retry_after = True
                            except ValueError:
                                pass
                elif 400 <= status_code < 500:
                    self.status_4xx_other += 1
                elif status_code >= 500:
                    self.status_5xx += 1

                self.recent_logs.appendleft({
                    "seq": seq,
                    "timestamp": time.time(),
                    "source_mode": src_mode,
                    "status_code": status_code,
                    "latency_ms": lat_ms,
                    "retry_after": retry_after,
                    "rate_limit_remaining": rl_remaining,
                    "error": err_msg,
                    "body_preview": body_preview,
                })

        try:
            async with httpx.AsyncClient(timeout=cfg["timeout_s"], follow_redirects=True) as client:
                start_ts = self.started_at or time.time()
                next_burst_ts = start_ts
                seq = 0

                while self.running:
                    now = time.time()
                    elapsed = now - start_ts
                    if elapsed >= cfg["duration_s"]:
                        self.stop_reason = "duration_completed"
                        break
                    if cfg["total_requests"] > 0 and self.sent_count >= cfg["total_requests"]:
                        self.stop_reason = "total_requests_completed"
                        break

                    if self._pause_until > now:
                        self.throttled_by_retry_after = True
                        await asyncio.sleep(min(0.15, self._pause_until - now))
                        if now - last_broadcast >= 0.25:
                            last_broadcast = now
                            await outbound_manager.broadcast_job(self)
                        continue
                    else:
                        self.throttled_by_retry_after = False

                    pattern = cfg["pattern"]
                    if pattern == "burst":
                        if now < next_burst_ts:
                            await asyncio.sleep(min(0.1, next_burst_ts - now))
                        else:
                            next_burst_ts = now + cfg["burst_interval_s"]
                            remaining_quota = (
                                cfg["total_requests"] - self.sent_count
                                if cfg["total_requests"] > 0
                                else cfg["burst_size"]
                            )
                            count = min(cfg["burst_size"], max(0, remaining_quota))
                            self.current_target_rps = round(count / max(0.2, cfg["burst_interval_s"]), 2)
                            for _ in range(count):
                                if not self.running:
                                    break
                                seq += 1
                                self.sent_count += 1
                                src_mode, payload = await next_payload()
                                t = asyncio.create_task(send_one(client, seq, src_mode, payload))
                                in_flight.add(t)
                                t.add_done_callback(in_flight.discard)
                    else:
                        if pattern == "ramp":
                            progress = min(1.0, elapsed / max(1.0, cfg["duration_s"]))
                            target_rps = cfg["rate_rps"] + (cfg["max_rps"] - cfg["rate_rps"]) * progress
                        elif pattern == "spike":
                            cycle = elapsed % max(1.0, cfg["burst_interval_s"] * 2.0)
                            in_spike = cycle < min(1.0, cfg["burst_interval_s"] * 0.4)
                            target_rps = cfg["max_rps"] if in_spike else cfg["rate_rps"]
                        else:
                            target_rps = cfg["rate_rps"]

                        self.current_target_rps = target_rps
                        seq += 1
                        self.sent_count += 1
                        src_mode, payload = await next_payload()
                        t = asyncio.create_task(send_one(client, seq, src_mode, payload))
                        in_flight.add(t)
                        t.add_done_callback(in_flight.discard)
                        await asyncio.sleep(1.0 / max(0.2, target_rps))

                    if time.time() - last_broadcast >= 0.25:
                        last_broadcast = time.time()
                        await outbound_manager.broadcast_job(self)

                if in_flight:
                    await asyncio.gather(*list(in_flight), return_exceptions=True)
        except asyncio.CancelledError:
            self.stop_reason = "stopped_by_user"
            for t in list(in_flight):
                t.cancel()
        except Exception as e:
            logger.error(f"OutboundLoadRunner error: {e}")
            self.stop_reason = f"error: {e}"
        finally:
            for gen in gens.values():
                aclose = getattr(gen, "aclose", None)
                if callable(aclose):
                    try:
                        await aclose()
                    except Exception:
                        pass
            self.running = False
            self.finished_at = time.time()
            await outbound_manager.broadcast_job(self)


class OutboundJobManager:
    """Manages independent OutboundLoadRunner instances keyed by job_id (e.g. per datasource)."""

    def __init__(self):
        self.jobs: Dict[str, OutboundLoadRunner] = {}

    def get_job(self, job_id: str = "default") -> OutboundLoadRunner:
        key = str(job_id or "default").strip() or "default"
        if key not in self.jobs:
            self.jobs[key] = OutboundLoadRunner(job_id=key)
        return self.jobs[key]

    def any_running(self) -> bool:
        return any(j.running for j in self.jobs.values())

    def get_all_statuses(self) -> Dict[str, Any]:
        return {jid: job.get_status() for jid, job in self.jobs.items()}

    async def broadcast_job(self, job: OutboundLoadRunner):
        await manager.broadcast({
            "type": "outbound_status",
            "job_id": job.job_id,
            "data": job.get_status(),
            "jobs": self.get_all_statuses(),
        })

    async def stop_all(self, reason: str = "stopped_by_user"):
        for job in list(self.jobs.values()):
            if job.running:
                await job.stop(reason=reason)


outbound_manager = OutboundJobManager()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await stream_worker.start()
    logger.info("Live streaming background worker initialized.")
    yield
    await outbound_manager.stop_all(reason="server_shutdown")
    if stream_worker.task:
        stream_worker.task.cancel()


app = FastAPI(title="Live Data Source Server", version="1.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After", "X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"],
)

@app.get("/api/modes")
async def get_modes():
    return JSONResponse(MODES_METADATA)


@app.get("/api/status")
async def get_status():
    uptime = time.time() - global_stats["start_time"]
    rate = global_stats["total_records"] / max(1.0, uptime)
    return JSONResponse({
        "status": "online",
        "current_mode": stream_worker.mode,
        "current_modes": stream_worker.modes,
        "current_url": stream_worker.url,
        "interval": stream_worker.interval,
        "is_paused": stream_worker.is_paused,
        "active_clients": len(manager.active_connections),
        "total_records": global_stats["total_records"],
        "anomalies_detected": global_stats["anomalies_detected"],
        "records_per_sec": round(rate, 2),
        "uptime_seconds": round(uptime, 1),
        "outgoing_shaper": outgoing_shapers["default"],
        "outgoing_shapers": outgoing_shapers,
        "outbound_running": outbound_manager.any_running(),
    })


@app.get("/api/snapshot")
async def get_snapshot(
    request: Request,
    limit: int = Query(default=100, ge=1, le=500),
    mode: Optional[str] = Query(default=None),
    modes: Optional[str] = Query(default=None),
    since: Optional[str] = Query(default=None),
    synthetic: bool = Query(default=False),
    delay_ms: Optional[int] = Query(default=None, ge=0, le=10000),
    jitter_ms: Optional[int] = Query(default=None, ge=0, le=5000),
    rate_limit_rpm: Optional[int] = Query(default=None, ge=0, le=10000),
    fail_rate_pct: Optional[float] = Query(default=None, ge=0.0, le=100.0),
    apply_shaper: bool = Query(default=True),
):
    shaping = effective_shaping(
        delay_ms=delay_ms,
        jitter_ms=jitter_ms,
        rate_limit_rpm=rate_limit_rpm,
        fail_rate_pct=fail_rate_pct,
        apply_shaper=apply_shaper,
    )
    limited = check_rest_rate_limit("rest_snapshot", shaping["rate_limit_rpm"], shaping["fail_rate_pct"])
    if limited is not None:
        return limited
    await apply_throttle_delay(shaping["delay_ms"], shaping["jitter_ms"])

    since_ts = _parse_since_ts(since or request.headers.get("x-since-timestamp"))

    if mode or modes:
        selected = resolve_modes(mode, modes)
        sliced = _filter_lane_records(selected, since_ts, limit)
        if not sliced and synthetic:
            sliced = [_normalize_record(r.get("_source_mode", selected[0]), r) for r in await _sample_records(selected, count=min(limit, 50))]
        return JSONResponse({
            "count": len(sliced),
            "mode": ",".join(selected),
            "modes": selected,
            "active": any(lane_active.get(m, False) for m in selected),
            "records": sliced,
        })

    base_records = recent_records
    if since_ts is not None:
        base_records = [r for r in base_records if float(r.get("_timestamp") or 0) >= since_ts]
    sliced = base_records[-limit:]
    return JSONResponse({
        "count": len(sliced),
        "mode": stream_worker.mode,
        "modes": stream_worker.modes,
        "records": sliced,
    })


async def _sample_records(selected_modes: List[str], count: int = 1) -> List[Dict[str, Any]]:
    """Sample `count` records distributed across `selected_modes` immediately."""
    results: List[Dict[str, Any]] = []
    gens = {m: get_generator(m, interval=0.0) for m in selected_modes}
    try:
        for i in range(count):
            m = selected_modes[i % len(selected_modes)]
            rec = await gens[m].__anext__()
            rec["_source_mode"] = rec.get("_source_mode", m)
            rec["_record_id"] = i + 1
            results.append(rec)
    finally:
        for g in gens.values():
            aclose = getattr(g, "aclose", None)
            if callable(aclose):
                try:
                    await aclose()
                except Exception:
                    pass
    return results


@app.get("/api/record")
async def get_latest_record(
    mode: Optional[str] = Query(default=None),
    modes: Optional[str] = Query(default=None),
    count: int = Query(default=1, ge=1, le=200),
    grouped: bool = Query(default=False),
    delay_ms: Optional[int] = Query(default=None, ge=0, le=10000),
    jitter_ms: Optional[int] = Query(default=None, ge=0, le=5000),
    rate_limit_rpm: Optional[int] = Query(default=None, ge=0, le=10000),
    fail_rate_pct: Optional[float] = Query(default=None, ge=0.0, le=100.0),
    apply_shaper: bool = Query(default=True),
):
    """
    Standard MockAPI REST endpoint returning 1 or more real-time records across 1 or multiple datasources.
    Supports artificial delay, jitter, and simulated HTTP 429 rate limiting.
    """
    selected = resolve_modes(mode, modes)
    mode_key = selected[0] if len(selected) == 1 else None
    shaping = effective_shaping(
        delay_ms=delay_ms,
        jitter_ms=jitter_ms,
        rate_limit_rpm=rate_limit_rpm,
        fail_rate_pct=fail_rate_pct,
        apply_shaper=apply_shaper,
        mode_key=mode_key,
    )
    limited = check_rest_rate_limit(f"rest_record_{mode_key or 'multi'}", shaping["rate_limit_rpm"], shaping["fail_rate_pct"])
    if limited is not None:
        return limited
    await apply_throttle_delay(shaping["delay_ms"], shaping["jitter_ms"])
    if grouped:
        sources: Dict[str, List[Dict[str, Any]]] = {}
        for m in selected:
            sampled = await _sample_records([m], count=count)
            sources[m] = [_record_lane_event(m, r) for r in sampled]
        return JSONResponse({"modes": selected, "count_per_source": count, "sources": sources})

    if count == 1 and len(selected) == 1:
        records = await _sample_records(selected, count=1)
        stored = _record_lane_event(selected[0], records[0])
        return JSONResponse(stored)

    total = count if (count > 1 or len(selected) == 1) else len(selected)
    records = await _sample_records(selected, count=total)
    stored_records = [_record_lane_event(r.get("_source_mode", selected[0]), r) for r in records]
    return JSONResponse({
        "modes": selected,
        "count": len(stored_records),
        "records": stored_records,
    })


@app.post("/api/lanes/{mode_id}/control")
async def control_lane(mode_id: str, payload: Dict[str, Any] = Body(...)):
    """Sync MultiSourceLanes UI controls (start/pause/clear/step) with server lane buffers."""
    action = str(payload.get("action") or "").lower()
    if action == "start":
        lane_active[mode_id] = True
    elif action == "pause":
        lane_active[mode_id] = False
    elif action == "clear":
        lane_buffers[mode_id] = []
        lane_seq_counters[mode_id] = 0
        recent_records[:] = [r for r in recent_records if r.get("_source_mode") != mode_id]
    return JSONResponse({
        "status": "ok",
        "mode": mode_id,
        "active": lane_active.get(mode_id, False),
        "buffered": len(lane_buffers.get(mode_id, [])),
    })


@app.get("/api/mock/{modes_spec}")
async def mock_api_endpoint(
    request: Request,
    modes_spec: str,
    count: int = Query(default=10, ge=0, le=10000),
    grouped: bool = Query(default=False),
    since: Optional[str] = Query(default=None),
    synthetic: bool = Query(default=False),
    delay_ms: Optional[int] = Query(default=None, ge=0, le=10000),
    jitter_ms: Optional[int] = Query(default=None, ge=0, le=5000),
    rate_limit_rpm: Optional[int] = Query(default=None, ge=0, le=10000),
    fail_rate_pct: Optional[float] = Query(default=None, ge=0.0, le=100.0),
    apply_shaper: bool = Query(default=True),
):
    """
    REST endpoint for single or multi-source feeds.
    Returns real buffered records produced by active/stepped lanes (0 rows when paused & empty),
    supporting `since` start-point filtering, or fresh timestamped test rows when `synthetic=true`.
    """
    selected = parse_modes(modes_spec)
    mode_key = selected[0] if len(selected) == 1 else None
    shaping = effective_shaping(
        delay_ms=delay_ms,
        jitter_ms=jitter_ms,
        rate_limit_rpm=rate_limit_rpm,
        fail_rate_pct=fail_rate_pct,
        apply_shaper=apply_shaper,
        mode_key=mode_key,
    )
    limited = check_rest_rate_limit(f"mock_{modes_spec}", shaping["rate_limit_rpm"], shaping["fail_rate_pct"])
    if limited is not None:
        return limited
    await apply_throttle_delay(shaping["delay_ms"], shaping["jitter_ms"])

    since_ts = _parse_since_ts(since or request.headers.get("x-since-timestamp"))
    any_active = any(lane_active.get(m, False) for m in selected)
    buffered_total = sum(len(lane_buffers.get(m, [])) for m in selected)
    synth_count = count if count > 0 else 10

    if grouped:
        sources: Dict[str, List[Dict[str, Any]]] = {}
        for m in selected:
            recs = _filter_lane_records([m], since_ts, count)
            if not recs and synthetic:
                recs = [_normalize_record(m, {**r, "_timestamp": time.time(), "timestamp": datetime.now(timezone.utc).isoformat()}) for r in await _sample_records([m], count=synth_count)]
            sources[m] = recs
        return JSONResponse({
            "modes": selected,
            "count_per_source": count,
            "active": any_active,
            "paused": not any_active,
            "buffered_total": buffered_total,
            "sources": sources,
        })

    records = _filter_lane_records(selected, since_ts, count)
    if not records and synthetic:
        now_ts = time.time()
        now_iso = datetime.fromtimestamp(now_ts, tz=timezone.utc).isoformat()
        records = [
            _normalize_record(r.get("_source_mode", selected[0]), {**r, "_timestamp": now_ts, "timestamp": now_iso})
            for r in await _sample_records(selected, count=synth_count)
        ]
    return JSONResponse({
        "modes": selected,
        "count": len(records),
        "active": any_active,
        "paused": not any_active,
        "buffered_total": buffered_total,
        "records": records,
    })


@app.get("/api/endpoints")
async def get_endpoints(request: Request):
    """
    Returns full, ready-to-use URLs for all modes, SSE streams, WebSocket endpoints, and REST APIs.
    """
    base_url = str(request.base_url).rstrip("/")
    ws_scheme = "wss" if request.url.scheme == "https" else "ws"
    ws_base = f"{ws_scheme}://{request.url.netloc}"

    endpoints = {
        "base_url": base_url,
        "ws_base_url": ws_base,
        "dashboard_ws": f"{ws_base}/ws",
        "multi_source_sse": f"{base_url}/api/stream/sse?modes=shopify_orders,shopify_inventory,shopify_checkouts&interval=1.0",
        "multi_source_ws": f"{ws_base}/ws/feed?modes=shopify_orders,shopify_inventory,shopify_checkouts&interval=1.0",
        "multi_source_mock": f"{base_url}/api/mock/shopify_orders,shopify_inventory,shopify_checkouts?count=10",
        "modes": [],
    }

    for m in MODES_METADATA:
        m_id = m["id"]
        endpoints["modes"].append({
            "id": m_id,
            "name": m["name"],
            "category": m["category"],
            "description": m["description"],
            "sse_url": f"{base_url}/api/stream/sse?mode={m_id}&interval=1.0",
            "ws_feed_url": f"{ws_base}/ws/feed?mode={m_id}&interval=1.0",
            "mock_url": f"{base_url}/api/mock/{m_id}?count=10",
            "record_url": f"{base_url}/api/record?mode={m_id}",
            "snapshot_url": f"{base_url}/api/snapshot?limit=50&mode={m_id}",
        })

    return JSONResponse(endpoints)


@app.get("/api/stream/sse")
async def stream_sse_endpoint(
    request: Request,
    mode: Optional[str] = Query(default=None),
    modes: Optional[str] = Query(default=None),
    interval: Optional[float] = Query(default=None),
    burst_size: Optional[int] = Query(default=None, ge=1, le=100),
    delay_ms: Optional[int] = Query(default=None, ge=0, le=10000),
    jitter_ms: Optional[int] = Query(default=None, ge=0, le=5000),
    apply_shaper: bool = Query(default=True),
    auto_start: bool = Query(default=False),
):
    """
    Server-Sent Events (SSE) live data stream endpoint.
    By default mirrors live lane activity (paused lanes emit 0 data rows until START or STEP is triggered).
    Pass `auto_start=true` for standalone continuous generation without UI lane activation.
    """
    selected = resolve_modes(mode, modes)
    mode_key = selected[0] if len(selected) == 1 else None
    shaping = effective_shaping(
        interval=interval,
        burst_size=burst_size,
        delay_ms=delay_ms,
        jitter_ms=jitter_ms,
        apply_shaper=apply_shaper,
        mode_key=mode_key,
    )
    mode_spec = ",".join(selected)
    gen_interval = shaping["interval"]
    eff_burst = shaping["burst_size"]
    eff_delay = shaping["delay_ms"]
    eff_jitter = shaping["jitter_ms"]

    async def event_generator():
        if not auto_start:
            q: asyncio.Queue = asyncio.Queue(maxsize=500)
            for m in selected:
                lane_sse_subscribers.setdefault(m, set()).add(q)
            try:
                while True:
                    if await request.is_disconnected():
                        break
                    try:
                        rec = await asyncio.wait_for(q.get(), timeout=3.0)
                        await apply_throttle_delay(eff_delay, eff_jitter)
                        yield f"data: {json.dumps(rec)}\n\n"
                    except asyncio.TimeoutError:
                        # Keep connection open cleanly while lane is paused or idle without emitting fake rows
                        yield ": keepalive\n\n"
            except asyncio.CancelledError:
                pass
            finally:
                for m in selected:
                    subs = lane_sse_subscribers.get(m)
                    if subs:
                        subs.discard(q)
            return

        if eff_burst > 1:
            gens = {m: get_generator(m, interval=0.0) for m in selected}
            seq = 0
            try:
                while True:
                    if await request.is_disconnected():
                        break
                    await apply_throttle_delay(eff_delay, eff_jitter)
                    for i in range(eff_burst):
                        if await request.is_disconnected():
                            break
                        m = selected[seq % len(selected)]
                        rec = await gens[m].__anext__()
                        seq += 1
                        rec["_record_id"] = seq
                        rec["_source_mode"] = rec.get("_source_mode", m)
                        rec = _normalize_record(rec["_source_mode"], rec)
                        yield f"data: {json.dumps(rec)}\n\n"
                    await asyncio.sleep(gen_interval)
            except asyncio.CancelledError:
                pass
            finally:
                for g in gens.values():
                    aclose = getattr(g, "aclose", None)
                    if callable(aclose):
                        try:
                            await aclose()
                        except Exception:
                            pass
        else:
            gen = get_generator(mode_spec, interval=gen_interval)
            try:
                async for record in gen:
                    if await request.is_disconnected():
                        break
                    await apply_throttle_delay(eff_delay, eff_jitter)
                    record = _normalize_record(record.get("_source_mode", selected[0]), record)
                    yield f"data: {json.dumps(record)}\n\n"
            except asyncio.CancelledError:
                pass

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "*",
            "X-Accel-Buffering": "no",
        },
    )


# ─── Outgoing Shaper & Outbound Load Tester Endpoints ─────────────────
@app.get("/api/outgoing/shaper")
async def get_outgoing_shaper(mode: Optional[str] = Query(default=None)):
    target = get_shaper_for_mode(mode)
    return JSONResponse({
        "shaper": target,
        "shapers": outgoing_shapers,
        "rate_limiter_buckets": rate_limiter.stats(),
    })


@app.post("/api/outgoing/shaper")
async def update_outgoing_shaper(payload: Dict[str, Any] = Body(...)):
    mode_key = str(payload.get("mode") or "default").strip() or "default"
    if mode_key not in outgoing_shapers:
        outgoing_shapers[mode_key] = _default_shaper()
    target = outgoing_shapers[mode_key]

    if "enabled" in payload:
        target["enabled"] = bool(payload["enabled"])
    if "profile" in payload:
        target["profile"] = str(payload["profile"])
    if "interval" in payload:
        target["interval"] = max(0.01, min(10.0, float(payload["interval"])))
    if "burst_size" in payload:
        target["burst_size"] = max(1, min(100, int(payload["burst_size"])))
    if "delay_ms" in payload:
        target["delay_ms"] = max(0, min(10000, int(payload["delay_ms"])))
    if "jitter_ms" in payload:
        target["jitter_ms"] = max(0, min(5000, int(payload["jitter_ms"])))
    if "rate_limit_rpm" in payload:
        target["rate_limit_rpm"] = max(0, min(10000, int(payload["rate_limit_rpm"])))
    if "fail_rate_pct" in payload:
        target["fail_rate_pct"] = max(0.0, min(100.0, float(payload["fail_rate_pct"])))

    await manager.broadcast({
        "type": "shaper_state",
        "mode": mode_key,
        "data": target,
        "shapers": outgoing_shapers,
    })
    return JSONResponse({"status": "success", "mode": mode_key, "shaper": target, "shapers": outgoing_shapers})


@app.post("/api/outgoing/shaper/reset_limiter")
async def reset_shaper_limiter():
    rate_limiter.reset()
    sink_limiter.reset()
    return JSONResponse({"status": "success", "message": "Rate limiter windows reset"})


@app.get("/api/outbound/status")
async def get_outbound_status(job_id: Optional[str] = Query(default=None)):
    if job_id:
        return JSONResponse(outbound_manager.get_job(job_id).get_status())
    jobs = outbound_manager.get_all_statuses()
    default_job = outbound_manager.get_job("default").get_status() if "default" in outbound_manager.jobs else (
        next(iter(jobs.values())) if jobs else OutboundLoadRunner("default").get_status()
    )
    return JSONResponse({
        **default_job,
        "running_count": sum(1 for j in outbound_manager.jobs.values() if j.running),
        "any_running": outbound_manager.any_running(),
        "jobs": jobs,
    })


@app.post("/api/outbound/start")
async def start_outbound_push(payload: Dict[str, Any] = Body(...)):
    try:
        modes = payload.get("modes")
        inferred_id = (
            modes[0] if isinstance(modes, list) and len(modes) == 1
            else (str(modes) if isinstance(modes, str) and "," not in modes else "default")
        )
        job_id = str(payload.get("job_id") or inferred_id or "default")
        job = outbound_manager.get_job(job_id)
        await job.start(payload)
        return JSONResponse({
            "status": "started",
            "job_id": job_id,
            "data": job.get_status(),
            "jobs": outbound_manager.get_all_statuses(),
        })
    except ValueError as e:
        return JSONResponse(status_code=400, content={"error": str(e)})


@app.post("/api/outbound/stop")
async def stop_outbound_push(
    job_id: Optional[str] = Query(default=None),
    payload: Optional[Dict[str, Any]] = Body(default=None),
):
    target_id = job_id or (payload.get("job_id") if isinstance(payload, dict) else None)
    if target_id:
        job = outbound_manager.get_job(target_id)
        await job.stop(reason="stopped_by_user")
        return JSONResponse({
            "status": "stopped",
            "job_id": target_id,
            "data": job.get_status(),
            "jobs": outbound_manager.get_all_statuses(),
        })
    await outbound_manager.stop_all(reason="stopped_by_user")
    return JSONResponse({"status": "stopped_all", "jobs": outbound_manager.get_all_statuses()})


@app.post("/api/outbound/reset")
async def reset_outbound_push(
    job_id: Optional[str] = Query(default=None),
    payload: Optional[Dict[str, Any]] = Body(default=None),
):
    target_id = job_id or (payload.get("job_id") if isinstance(payload, dict) else None)
    if target_id:
        job = outbound_manager.get_job(target_id)
        job.reset()
        return JSONResponse({
            "status": "reset",
            "job_id": target_id,
            "data": job.get_status(),
            "jobs": outbound_manager.get_all_statuses(),
        })
    for job in outbound_manager.jobs.values():
        job.reset()
    return JSONResponse({"status": "reset_all", "jobs": outbound_manager.get_all_statuses()})


@app.api_route("/api/test-sink", methods=["GET", "POST", "PUT", "PATCH"])
async def built_in_test_sink(
    request: Request,
    limit_rpm: int = Query(default=60, ge=0, le=10000),
    delay_ms: int = Query(default=0, ge=0, le=5000),
):
    """
    Built-in simulated rate-limited webhook receiver so users can verify outbound bursts & 429 behavior immediately.
    """
    if delay_ms > 0:
        await asyncio.sleep(delay_ms / 1000.0)
    if limit_rpm > 0:
        allowed, remaining, reset_s = sink_limiter.check("test_sink", limit_rpm)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"ok": False, "error": "sink_rate_limit_exceeded", "limit_rpm": limit_rpm, "retry_after": reset_s},
                headers={
                    "Retry-After": str(reset_s),
                    "X-RateLimit-Limit": str(limit_rpm),
                    "X-RateLimit-Remaining": "0",
                },
            )
        return JSONResponse(
            status_code=200,
            content={"ok": True, "received_at": time.time(), "limit_rpm": limit_rpm, "remaining": remaining},
            headers={
                "X-RateLimit-Limit": str(limit_rpm),
                "X-RateLimit-Remaining": str(remaining),
            },
        )
    return JSONResponse({"ok": True, "received_at": time.time()})


@app.post("/api/control")
async def control_stream(payload: Dict[str, Any] = Body(...)):
    """
    REST API endpoint for controlling stream from external applications:
      POST /api/control
      { "action": "set_modes", "modes": ["shopify_orders", "shopify_inventory"], "interval": 0.5 }
    """
    action = payload.get("action")
    if action == "set_modes":
        modes = payload.get("modes") or ["market"]
        interval = payload.get("interval")
        auto_start = bool(payload.get("auto_start", False))
        await stream_worker.set_modes(modes, interval, auto_start=auto_start)
    elif action == "set_mode":
        mode = payload.get("mode", "market")
        interval = payload.get("interval")
        auto_start = bool(payload.get("auto_start", False))
        await stream_worker.set_source(f"generator://{mode}", interval, auto_start=auto_start)
    elif action == "set_source":
        url = payload.get("url", "generator://market")
        interval = payload.get("interval")
        auto_start = bool(payload.get("auto_start", False))
        await stream_worker.set_source(url, interval, auto_start=auto_start)
    elif action == "set_interval":
        await stream_worker.set_interval(float(payload.get("interval", 1.0)))
    elif action == "pause":
        stream_worker.is_paused = True
    elif action == "resume":
        stream_worker.is_paused = False
    elif action == "toggle_pause":
        stream_worker.is_paused = not stream_worker.is_paused
    elif action == "step":
        await stream_worker.step_once()

    return JSONResponse({
        "status": "success",
        "current_mode": stream_worker.mode,
        "current_modes": stream_worker.modes,
        "interval": stream_worker.interval,
        "is_paused": stream_worker.is_paused,
    })


@app.websocket("/ws")
@app.websocket("/ws/stream")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    await websocket.send_text(json.dumps({
        "type": "handshake",
        "mode": stream_worker.mode,
        "modes": stream_worker.modes,
        "url": stream_worker.url,
        "interval": stream_worker.interval,
        "is_paused": stream_worker.is_paused,
        "total_records": global_stats["total_records"],
        "anomalies_detected": global_stats["anomalies_detected"],
        "available_modes": [m["id"] for m in MODES_METADATA],
        "snapshot": recent_records[-30:],
        "outgoing_shaper": outgoing_shapers["default"],
        "outgoing_shapers": outgoing_shapers,
        "outbound_jobs": outbound_manager.get_all_statuses(),
    }))
    try:
        while True:
            text = await websocket.receive_text()
            try:
                msg = json.loads(text)
                action = msg.get("action") or msg.get("type")

                if action == "set_source":
                    url = msg.get("url") or f"generator://{msg.get('mode', 'market')}"
                    interval = msg.get("interval")
                    auto_start = msg.get("auto_start", False)
                    await stream_worker.set_source(url, interval, auto_start=auto_start)
                elif action == "set_mode":
                    mode = msg.get("mode", "market")
                    auto_start = msg.get("auto_start", False)
                    await stream_worker.set_source(f"generator://{mode}", msg.get("interval"), auto_start=auto_start)
                elif action == "set_modes":
                    modes = msg.get("modes") or ["market"]
                    auto_start = msg.get("auto_start", False)
                    await stream_worker.set_modes(modes, msg.get("interval"), auto_start=auto_start)
                elif action == "set_interval":
                    await stream_worker.set_interval(float(msg.get("interval", 1.0)))
                elif action == "step":
                    await stream_worker.step_once()
                elif action in ("pause", "stop"):
                    stream_worker.is_paused = True
                    await manager.broadcast({
                        "type": "control_state",
                        "is_paused": True,
                        "mode": stream_worker.mode,
                        "modes": stream_worker.modes,
                    })
                elif action in ("resume", "start"):
                    stream_worker.is_paused = False
                    await manager.broadcast({
                        "type": "control_state",
                        "is_paused": False,
                        "mode": stream_worker.mode,
                        "modes": stream_worker.modes,
                    })
                elif action == "toggle_pause":
                    stream_worker.is_paused = not stream_worker.is_paused
                    await manager.broadcast({
                        "type": "control_state",
                        "is_paused": stream_worker.is_paused,
                        "mode": stream_worker.mode,
                        "modes": stream_worker.modes,
                    })
                elif action == "get_snapshot":
                    await websocket.send_text(json.dumps({
                        "type": "snapshot",
                        "records": recent_records[-50:],
                    }))
            except json.JSONDecodeError:
                logger.warning(f"Invalid JSON received: {text}")
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.error(f"WebSocket client error: {e}")
        manager.disconnect(websocket)


@app.websocket("/ws/feed")
async def websocket_feed_endpoint(
    websocket: WebSocket,
    mode: Optional[str] = Query(default=None),
    modes: Optional[str] = Query(default=None),
    interval: Optional[float] = Query(default=None),
    burst_size: Optional[int] = Query(default=None),
    delay_ms: Optional[int] = Query(default=None),
    jitter_ms: Optional[int] = Query(default=None),
    apply_shaper: bool = Query(default=True),
):
    """
    Dedicated independent WebSocket feed for external websites and client applications.
    Supports single (`mode=`) or multiple (`modes=a,b,c`) datasources, bursts, and throttle jitter.
    """
    await websocket.accept()
    selected = resolve_modes(mode, modes, fallback=["market"])
    mode_key = selected[0] if len(selected) == 1 else None
    shaping = effective_shaping(
        interval=interval,
        burst_size=burst_size,
        delay_ms=delay_ms,
        jitter_ms=jitter_ms,
        apply_shaper=apply_shaper,
        mode_key=mode_key,
    )
    mode_spec = ",".join(selected)
    sec = shaping["interval"]
    eff_burst = shaping["burst_size"]
    eff_delay = shaping["delay_ms"]
    eff_jitter = shaping["jitter_ms"]

    for m in selected:
        lane_active[m] = True
    try:
        if eff_burst > 1:
            gens = {m: get_generator(m, interval=0.0) for m in selected}
            seq = 0
            try:
                while True:
                    await apply_throttle_delay(eff_delay, eff_jitter)
                    for _ in range(eff_burst):
                        m = selected[seq % len(selected)]
                        rec = await gens[m].__anext__()
                        seq += 1
                        rec["_record_id"] = seq
                        rec["_source_mode"] = rec.get("_source_mode", m)
                        stored = _record_lane_event(rec["_source_mode"], rec)
                        await websocket.send_text(json.dumps({
                            "type": "record",
                            "mode": stored["_source_mode"],
                            "modes": selected,
                            "data": stored,
                        }))
                    await asyncio.sleep(sec)
            finally:
                for g in gens.values():
                    aclose = getattr(g, "aclose", None)
                    if callable(aclose):
                        try:
                            await aclose()
                        except Exception:
                            pass
        else:
            gen = get_generator(mode_spec, interval=sec)
            async for record in gen:
                await apply_throttle_delay(eff_delay, eff_jitter)
                rec_mode = record.get("_source_mode", selected[0])
                stored = _record_lane_event(rec_mode, record)
                await websocket.send_text(json.dumps({
                    "type": "record",
                    "mode": stored["_source_mode"],
                    "modes": selected,
                    "data": stored,
                }))
    except (WebSocketDisconnect, asyncio.CancelledError):
        pass
    except Exception as e:
        logger.error(f"WebSocket feed error for modes '{mode_spec}': {e}")
    finally:
        for m in selected:
            lane_active[m] = False

# Mount static files from compiled React frontend if frontend/dist exists
frontend_dist = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frontend", "dist")
if os.path.exists(frontend_dist):
    assets_dir = os.path.join(frontend_dist, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = os.path.join(frontend_dist, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        index_file = os.path.join(frontend_dist, "index.html")
        if os.path.exists(index_file):
            return FileResponse(index_file)
        return JSONResponse({"detail": "Frontend build not found"}, status_code=404)

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    logger.info(f"Starting Live Data Source Server on 0.0.0.0:{port}...")
    uvicorn.run("server:app", host="0.0.0.0", port=port, reload=False)
