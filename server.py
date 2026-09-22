"""
Live Data Source Streaming Server
FastAPI + WebSocket hub for data_generator.py and stream_connector.py
"""
import os
import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from typing import Dict, Any, List, Set
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, Body, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
import uvicorn

from data_generator import GENERATORS, get_generator
from stream_connector import StreamConnector

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("StreamingServer")

MODES_METADATA = [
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
        "id": "ecommerce",
        "name": "E-Commerce Live Events",
        "description": "Real-time user event stream with views, carts, orders, revenue & flash surge spikes",
        "category": "Retail & Analytics",
        "icon": "ShoppingCart",
        "keyMetrics": ["price", "quantity", "revenue", "page_load_ms"],
        "anomalyTypes": ["bulk_purchase", "slow_response"]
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

# In-memory rolling buffer for snapshots
MEMORY_BUFFER_SIZE = 500
recent_records: List[Dict[str, Any]] = []
global_stats = {
    "total_records": 0,
    "anomalies_detected": 0,
    "start_time": time.time(),
    "current_mode": "market",
}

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
        for connection in list(self.active_connections):
            try:
                await connection.send_text(json.dumps(message))
            except Exception:
                dead.append(connection)
        for d in dead:
            self.disconnect(d)

manager = ConnectionManager()

# Global background streaming loop
class GlobalStreamWorker:
    def __init__(self):
        self.mode = "market"
        self.url = "generator://market"
        self.interval = 1.0
        self.is_paused = True  # Starts in Standby - starts only when user clicks Start
        self.connector: StreamConnector = None
        self.task: asyncio.Task = None

    async def start(self):
        self.task = asyncio.create_task(self._run_loop())

    async def set_source(self, url: str, interval: float = None, auto_start: bool = False):
        self.url = url
        if interval is not None:
            self.interval = max(0.05, min(10.0, float(interval)))
        if url.startswith("generator://"):
            self.mode = url.replace("generator://", "").strip("/") or "market"
            global_stats["current_mode"] = self.mode
        else:
            self.mode = "custom"
            global_stats["current_mode"] = url

        if not auto_start:
            self.is_paused = True  # Hold in standby until user clicks start

        logger.info(f"Stream source changed to: {self.url} (interval: {self.interval}s, paused={self.is_paused})")

    async def _run_loop(self):
        while True:
            try:
                self.connector = StreamConnector(self.url, stream_interval=self.interval)
                async for record in self.connector.connect():
                    while self.is_paused:
                        await asyncio.sleep(0.1)

                    global_stats["total_records"] += 1
                    if record.get("_anomaly_injected") or record.get("threat_level") in ("HIGH", "CRITICAL"):
                        global_stats["anomalies_detected"] += 1

                    # Append to ring buffer
                    recent_records.append(record)
                    if len(recent_records) > MEMORY_BUFFER_SIZE:
                        recent_records.pop(0)

                    # Broadcast record to connected frontends
                    await manager.broadcast({
                        "type": "record",
                        "data": record,
                        "meta": {
                            "mode": self.mode,
                            "url": self.url,
                            "interval": self.interval,
                            "total_records": global_stats["total_records"],
                            "anomalies_detected": global_stats["anomalies_detected"],
                        }
                    })

                    # Adapt dynamically to interval changes
                    if self.connector.stream_interval != self.interval:
                        self.connector.stream_interval = self.interval

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Stream loop exception: {e}")
                await asyncio.sleep(1.0)

stream_worker = GlobalStreamWorker()

@asynccontextmanager
async def lifespan(app: FastAPI):
    await stream_worker.start()
    logger.info("Live streaming background worker initialized.")
    yield
    if stream_worker.task:
        stream_worker.task.cancel()

app = FastAPI(title="Live Data Source Server", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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
        "current_url": stream_worker.url,
        "interval": stream_worker.interval,
        "is_paused": stream_worker.is_paused,
        "active_clients": len(manager.active_connections),
        "total_records": global_stats["total_records"],
        "anomalies_detected": global_stats["anomalies_detected"],
        "records_per_sec": round(rate, 2),
        "uptime_seconds": round(uptime, 1),
    })

@app.get("/api/snapshot")
async def get_snapshot(limit: int = Query(default=100, ge=1, le=500)):
    return JSONResponse({
        "count": len(recent_records[-limit:]),
        "mode": stream_worker.mode,
        "records": recent_records[-limit:]
    })

@app.get("/api/record")
async def get_latest_record(mode: str = Query(default=None)):
    """
    Standard REST API endpoint returning a single real-time record.
    Consumable by any website using standard HTTP GET fetch / axios:
      const res = await fetch('http://localhost:8000/api/record?mode=market');
      const data = await res.json();
    """
    req_mode = mode or stream_worker.mode
    if req_mode not in GENERATORS and not str(req_mode).startswith("generator://"):
        req_mode = "market"
    elif str(req_mode).startswith("generator://"):
        req_mode = str(req_mode).replace("generator://", "").strip("/") or "market"

    gen = get_generator(req_mode, interval=0.05)
    async for rec in gen:
        return JSONResponse(rec)


@app.get("/api/endpoints")
async def get_endpoints(request: Request):
    """
    Returns full, ready-to-use URLs for all modes, SSE streams, WebSocket endpoints, and REST APIs.
    Dynamically resolved using the incoming request's host/scheme.
    """
    base_url = str(request.base_url).rstrip("/")
    ws_scheme = "wss" if request.url.scheme == "https" else "ws"
    ws_base = f"{ws_scheme}://{request.url.netloc}"

    endpoints = {
        "base_url": base_url,
        "ws_base_url": ws_base,
        "dashboard_ws": f"{ws_base}/ws",
        "modes": []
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
            "snapshot_url": f"{base_url}/api/snapshot?limit=50",
        })

    return JSONResponse(endpoints)

@app.get("/api/stream/sse")
async def stream_sse_endpoint(
    request: Request,
    mode: str = Query(default=None),
    interval: float = Query(default=None)
):
    """
    Server-Sent Events (SSE) live data stream endpoint.
    Consumable by any website using standard JavaScript EventSource:
      const es = new EventSource('https://<your-domain>/api/stream/sse?mode=market&interval=1.0');
      es.onmessage = (e) => console.log(JSON.parse(e.data));
    """
    gen_mode = mode or stream_worker.mode
    if gen_mode not in GENERATORS and not gen_mode.startswith("generator://"):
        gen_mode = "market"
    elif gen_mode.startswith("generator://"):
        gen_mode = gen_mode.replace("generator://", "").strip("/") or "market"

    try:
        gen_interval = float(interval) if interval is not None else stream_worker.interval
        gen_interval = max(0.05, min(10.0, gen_interval))
    except (ValueError, TypeError):
        gen_interval = 1.0

    async def event_generator():
        gen = get_generator(gen_mode, interval=gen_interval)
        try:
            async for record in gen:
                if await request.is_disconnected():
                    break
                data = json.dumps(record)
                yield f"data: {data}\n\n"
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
        }
    )

@app.post("/api/control")
async def control_stream(payload: Dict[str, Any] = Body(...)):
    """
    REST API endpoint for controlling stream from external applications:
      POST /api/control
      { "action": "set_mode", "mode": "sensors", "interval": 0.5 }
    """
    action = payload.get("action")
    if action == "set_mode":
        mode = payload.get("mode", "market")
        interval = payload.get("interval")
        await stream_worker.set_source(f"generator://{mode}", interval)
    elif action == "set_source":
        url = payload.get("url", "generator://market")
        interval = payload.get("interval")
        await stream_worker.set_source(url, interval)
    elif action == "set_interval":
        stream_worker.interval = max(0.05, min(10.0, float(payload.get("interval", 1.0))))
        if stream_worker.connector:
            stream_worker.connector.stream_interval = stream_worker.interval
    elif action == "pause":
        stream_worker.is_paused = True
    elif action == "resume":
        stream_worker.is_paused = False
    elif action == "toggle_pause":
        stream_worker.is_paused = not stream_worker.is_paused

    return JSONResponse({
        "status": "success",
        "current_mode": stream_worker.mode,
        "interval": stream_worker.interval,
        "is_paused": stream_worker.is_paused,
    })

@app.websocket("/ws")
@app.websocket("/ws/stream")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    # Send initial hand-shake state
    await websocket.send_text(json.dumps({
        "type": "handshake",
        "mode": stream_worker.mode,
        "url": stream_worker.url,
        "interval": stream_worker.interval,
        "is_paused": stream_worker.is_paused,
        "total_records": global_stats["total_records"],
        "anomalies_detected": global_stats["anomalies_detected"],
        "available_modes": [m["id"] for m in MODES_METADATA],
        "snapshot": recent_records[-30:],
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
                elif action == "set_interval":
                    stream_worker.interval = max(0.05, min(10.0, float(msg.get("interval", 1.0))))
                    if stream_worker.connector:
                        stream_worker.connector.stream_interval = stream_worker.interval
                elif action in ("pause", "stop"):
                    stream_worker.is_paused = True
                    await manager.broadcast({
                        "type": "control_state",
                        "is_paused": True,
                        "mode": stream_worker.mode
                    })
                elif action in ("resume", "start"):
                    stream_worker.is_paused = False
                    await manager.broadcast({
                        "type": "control_state",
                        "is_paused": False,
                        "mode": stream_worker.mode
                    })
                elif action == "toggle_pause":
                    stream_worker.is_paused = not stream_worker.is_paused
                    await manager.broadcast({
                        "type": "control_state",
                        "is_paused": stream_worker.is_paused,
                        "mode": stream_worker.mode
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
    mode: str = Query(default="market"),
    interval: float = Query(default=1.0)
):
    """
    Dedicated independent WebSocket feed for external websites and client applications.
    Streams real-time records continuously without requiring dashboard state sync.
    Usage:
      const ws = new WebSocket("wss://your-domain/ws/feed?mode=market&interval=1.0");
      ws.onmessage = (e) => console.log(JSON.parse(e.data));
    """
    await websocket.accept()
    valid_mode = mode if mode in GENERATORS else "market"
    try:
        sec = max(0.05, min(10.0, float(interval)))
    except (ValueError, TypeError):
        sec = 1.0

    gen = get_generator(valid_mode, interval=sec)
    try:
        async for record in gen:
            await websocket.send_text(json.dumps({
                "type": "record",
                "mode": valid_mode,
                "data": record
            }))
    except (WebSocketDisconnect, asyncio.CancelledError):
        pass
    except Exception as e:
        logger.error(f"WebSocket feed error for mode '{valid_mode}': {e}")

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
