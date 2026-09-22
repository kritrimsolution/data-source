"""
Universal Stream Connector
Connects to any data source URL (CSV, JSON API, WebSocket, SSE, generator://, kafka://)
and yields records one at a time as an async generator.
"""
import asyncio
import json
import time
import logging
from io import StringIO
from typing import AsyncGenerator, Dict, Any, Optional
from urllib.parse import parse_qs, unquote, urlparse
import urllib.request

try:
    import pandas as pd
except ImportError:
    pd = None

try:
    import aiohttp
except ImportError:
    aiohttp = None

try:
    import httpx
except ImportError:
    httpx = None

try:
    from backend.config import DEFAULT_STREAM_INTERVAL
except ImportError:
    DEFAULT_STREAM_INTERVAL = 1.0

try:
    from backend.ingestion.data_generator import get_generator
except ImportError:
    try:
        from data_generator import get_generator
    except ImportError:
        import sys
        import os
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from data_generator import get_generator

logger = logging.getLogger(__name__)



class StreamConnector:
    """
    Universal connector: paste any URL and it auto-detects the source type,
    connects, and streams records in real-time.
    """

    def __init__(self, url: str, stream_interval: float = None, source_type: str = None):
        self.url = url
        self.stream_interval = stream_interval or DEFAULT_STREAM_INTERVAL
        self.forced_type = source_type
        self.is_running = False
        self.records_fetched = 0
        self._session: Optional[aiohttp.ClientSession] = None

    async def detect_source_type(self) -> str:
        """Auto-detect if URL is CSV, JSON API, WebSocket, SSE, or generator."""
        if self.forced_type:
            forced = str(self.forced_type).strip().lower()
            if forced in {"apache", "apache_kafka", "kafka"}:
                return "kafka"
            return forced
        url_lower = self.url.lower()
        if url_lower.startswith("kafka://") or url_lower.startswith("kafka+ssl://"):
            return "kafka"
        if url_lower.startswith("generator://"):
            return "generator"
        if url_lower.startswith("wss://") or url_lower.startswith("ws://"):
            return "websocket"
        if url_lower.endswith(".csv"):
            return "csv"
        if "stream" in url_lower and "wikimedia" in url_lower:
            return "sse"
        if url_lower.endswith(".geojson") or url_lower.endswith(".json"):
            return "json_api"
        # Default: try as JSON API
        return "json_api"

    # ── CSV Streaming (row-by-row simulation) ──────────────────────────
    async def stream_csv(self) -> AsyncGenerator[Dict[str, Any], None]:
        """Download a CSV from URL and stream each row with a delay."""
        text = ""
        if httpx is not None:
            async with httpx.AsyncClient() as client:
                resp = await client.get(self.url)
                text = resp.text
        elif aiohttp is not None:
            async with aiohttp.ClientSession() as session:
                async with session.get(self.url) as resp:
                    text = await resp.text()
        else:
            with urllib.request.urlopen(self.url) as resp:
                text = resp.read().decode("utf-8")

        if pd is not None:
            df = pd.read_csv(StringIO(text))
            rows = [r.to_dict() for _, r in df.iterrows()]
        else:
            import csv
            reader = csv.DictReader(StringIO(text))
            rows = list(reader)

        logger.info(f"CSV loaded: {len(rows)} rows")
        self.is_running = True
        for row in rows:
            if not self.is_running:
                break
            self.records_fetched += 1
            record = dict(row)
            record["_timestamp"] = time.time()
            record["_record_id"] = self.records_fetched
            yield record
            await asyncio.sleep(self.stream_interval)

    # ── JSON API Polling ───────────────────────────────────────────────
    async def stream_json_api(self) -> AsyncGenerator[Dict[str, Any], None]:
        """Poll a REST JSON API endpoint repeatedly."""
        self.is_running = True
        if httpx is not None:
            async with httpx.AsyncClient(timeout=10.0) as client:
                while self.is_running:
                    try:
                        resp = await client.get(self.url)
                        data = resp.json()
                        records = self._flatten_json(data)
                        for rec in records:
                            self.records_fetched += 1
                            rec["_timestamp"] = time.time()
                            rec["_record_id"] = self.records_fetched
                            yield rec
                    except Exception as e:
                        logger.error(f"JSON API error: {e}")
                        yield {"_error": str(e), "_timestamp": time.time()}
                    await asyncio.sleep(self.stream_interval)
        elif aiohttp is not None:
            session = aiohttp.ClientSession()
            try:
                while self.is_running:
                    try:
                        async with session.get(self.url) as resp:
                            data = await resp.json()
                        records = self._flatten_json(data)
                        for rec in records:
                            self.records_fetched += 1
                            rec["_timestamp"] = time.time()
                            rec["_record_id"] = self.records_fetched
                            yield rec
                    except Exception as e:
                        logger.error(f"JSON API error: {e}")
                        yield {"_error": str(e), "_timestamp": time.time()}
                    await asyncio.sleep(self.stream_interval)
            finally:
                await session.close()
        else:
            while self.is_running:
                try:
                    req = urllib.request.Request(self.url, headers={"User-Agent": "Mozilla/5.0"})
                    with urllib.request.urlopen(req, timeout=10) as resp:
                        data = json.loads(resp.read().decode("utf-8"))
                    records = self._flatten_json(data)
                    for rec in records:
                        self.records_fetched += 1
                        rec["_timestamp"] = time.time()
                        rec["_record_id"] = self.records_fetched
                        yield rec
                except Exception as e:
                    logger.error(f"JSON API error: {e}")
                    yield {"_error": str(e), "_timestamp": time.time()}
                await asyncio.sleep(self.stream_interval)

    def _flatten_json(self, data) -> list:
        """Flatten nested JSON structures into a list of flat dicts."""
        if isinstance(data, list):
            return [self._flatten_record(d) for d in data]
        if isinstance(data, dict):
            # USGS earthquake GeoJSON
            if "features" in data:
                return [self._flatten_record(f) for f in data["features"]]
            # Open-Meteo current weather
            if "current" in data:
                rec = {}
                rec.update(data.get("current", {}))
                return [self._flatten_record(rec)]
            return [self._flatten_record(data)]
        return [{"value": data}]

    def _flatten_record(self, d: dict, parent_key: str = "", sep: str = "_") -> dict:
        """Recursively flatten a dict and extract nested fields into flat keys."""
        if not isinstance(d, dict):
            return {"value": d}
        items = {}
        for k, v in d.items():
            new_key = f"{parent_key}{sep}{k}" if parent_key else str(k)
            if isinstance(v, dict):
                items.update(self._flatten_record(v, new_key, sep))
            elif isinstance(v, list):
                if v and isinstance(v[0], dict):
                    for i, item in enumerate(v[:3]):  # limit to 3 sub-items
                        items.update(self._flatten_record(item, f"{new_key}_{i}", sep))
                else:
                    items[new_key] = str(v)
            else:
                items[new_key] = v
        return items

    @staticmethod
    def _is_number(val: Any) -> bool:
        try:
            float(val)
            return True
        except (ValueError, TypeError):
            return False

    # ── WebSocket (true real-time) ─────────────────────────────────────
    async def stream_websocket(self) -> AsyncGenerator[Dict[str, Any], None]:
        """Connect to a WebSocket and yield each message as a record."""
        self.is_running = True
        try:
            import websockets
            async with websockets.connect(self.url) as ws:
                logger.info(f"WebSocket connected: {self.url}")
                while self.is_running:
                    try:
                        raw = await ws.recv()
                        try:
                            data = json.loads(raw)
                        except Exception:
                            data = {"raw": raw}

                        if isinstance(data, dict) and not any(k.startswith("_") for k in data):
                            has_nested = any(isinstance(v, dict) for v in data.values())
                            all_numeric_values = all(
                                isinstance(v, (int, float)) or (isinstance(v, str) and self._is_number(v))
                                for v in data.values()
                            )
                            if all_numeric_values and len(data) > 1 and not has_nested:
                                for asset, price in data.items():
                                    self.records_fetched += 1
                                    yield {
                                        "asset": asset,
                                        "price": float(price) if self._is_number(price) else price,
                                        "_timestamp": time.time(),
                                        "_record_id": self.records_fetched
                                    }
                                continue

                        self.records_fetched += 1
                        flat = self._flatten_record(data) if isinstance(data, dict) else {"value": data}
                        flat["_timestamp"] = time.time()
                        flat["_record_id"] = self.records_fetched
                        yield flat
                    except Exception as e:
                        logger.error(f"WebSocket frame error: {e}")
                        break
        except Exception as e:
            logger.error(f"WebSocket connection error: {e}")
            yield {"_error": str(e), "_timestamp": time.time()}

    # ── SSE (Server-Sent Events) ───────────────────────────────────────
    async def stream_sse(self) -> AsyncGenerator[Dict[str, Any], None]:
        """Connect to an SSE endpoint."""
        self.is_running = True
        try:
            if httpx is not None:
                async with httpx.AsyncClient(timeout=None) as client:
                    async with client.stream("GET", self.url, headers={"Accept": "text/event-stream"}) as resp:
                        logger.info(f"SSE connected via httpx: {self.url}")
                        async for line in resp.aiter_lines():
                            if not self.is_running:
                                break
                            if line.startswith("data:"):
                                raw = line[5:].strip()
                                try:
                                    data = json.loads(raw)
                                    flat = self._flatten_record(data) if isinstance(data, dict) else {"value": data}
                                except Exception:
                                    flat = {"raw": raw}
                                self.records_fetched += 1
                                flat["_timestamp"] = time.time()
                                flat["_record_id"] = self.records_fetched
                                yield flat
            elif aiohttp is not None:
                session = aiohttp.ClientSession()
                try:
                    async with session.get(self.url, headers={"Accept": "text/event-stream"}) as resp:
                        logger.info(f"SSE connected via aiohttp: {self.url}")
                        buffer = ""
                        async for chunk in resp.content.iter_any():
                            if not self.is_running:
                                break
                            buffer += chunk.decode("utf-8", errors="replace")
                            while "\n\n" in buffer:
                                event_text, buffer = buffer.split("\n\n", 1)
                                data_lines = [
                                    line[len("data:"):].strip()
                                    for line in event_text.split("\n")
                                    if line.startswith("data:")
                                ]
                                if data_lines:
                                    raw = "\n".join(data_lines)
                                    try:
                                        data = json.loads(raw)
                                        flat = self._flatten_record(data) if isinstance(data, dict) else {"value": data}
                                    except Exception:
                                        flat = {"raw": raw}
                                    self.records_fetched += 1
                                    flat["_timestamp"] = time.time()
                                    flat["_record_id"] = self.records_fetched
                                    yield flat
                finally:
                    await session.close()
        except Exception as e:
            logger.error(f"SSE error: {e}")
            yield {"_error": str(e), "_timestamp": time.time()}

    # ── Built-in Generator (no network needed) ────────────────────────
    async def stream_generator(self) -> AsyncGenerator[Dict[str, Any], None]:
        """Stream from the built-in data generator. URL format: generator://mode"""
        mode = self.url.replace("generator://", "").strip("/") or "market"
        logger.info(f"Starting built-in generator: mode={mode}, interval={self.stream_interval}s")
        self.is_running = True
        async for record in get_generator(mode, interval=self.stream_interval):
            if not self.is_running:
                break
            self.records_fetched += 1
            # _timestamp and _record_id are already set by generator
            yield record

    # ── Apache Kafka ────────────────────────────────────────────────────
    async def stream_kafka(self) -> AsyncGenerator[Dict[str, Any], None]:
        """Consume messages from Apache Kafka.

        URL format:
        kafka://host1:9092,host2:9092/topic?group_id=streaming-dashboard&offset_reset=latest&value=json
        kafka+ssl://host1:9093/topic?group_id=streaming-dashboard&offset_reset=earliest&value=text
        """
        try:
            from aiokafka import AIOKafkaConsumer
        except Exception:
            msg = "Kafka source requested but aiokafka is not installed. Run: pip install aiokafka"
            logger.error(msg)
            yield {"_error": msg, "_timestamp": time.time()}
            return

        cfg = self._parse_kafka_url()
        if not cfg["bootstrap_servers"] or not cfg["topic"]:
            msg = "Invalid Kafka URL. Expected kafka://<bootstrap_servers>/<topic>?group_id=<id>"
            logger.error(msg)
            yield {"_error": msg, "_timestamp": time.time()}
            return

        self.is_running = True
        consumer = AIOKafkaConsumer(
            cfg["topic"],
            bootstrap_servers=cfg["bootstrap_servers"],
            group_id=cfg["group_id"],
            auto_offset_reset=cfg["offset_reset"],
            enable_auto_commit=True,
            consumer_timeout_ms=1000,
            security_protocol="SSL" if cfg["use_ssl"] else "PLAINTEXT",
        )
        try:
            await consumer.start()
            logger.info(
                "Kafka consumer started: topic=%s brokers=%s group_id=%s",
                cfg["topic"],
                ",".join(cfg["bootstrap_servers"]),
                cfg["group_id"],
            )
            while self.is_running:
                batches = await consumer.getmany(timeout_ms=1000, max_records=200)
                if not batches:
                    await asyncio.sleep(min(self.stream_interval, 0.2))
                    continue

                for _tp, messages in batches.items():
                    for msg in messages:
                        if not self.is_running:
                            break

                        payload = self._decode_kafka_value(msg.value, cfg["value_format"])
                        if isinstance(payload, dict):
                            rec = self._flatten_record(payload)
                        else:
                            rec = {"value": payload}

                        if msg.key is not None:
                            rec["_kafka_key"] = self._decode_kafka_value(msg.key, "text")
                        rec["_kafka_topic"] = msg.topic
                        rec["_kafka_partition"] = msg.partition
                        rec["_kafka_offset"] = msg.offset
                        if msg.timestamp is not None:
                            rec["_kafka_message_ts"] = msg.timestamp / 1000.0

                        self.records_fetched += 1
                        rec["_timestamp"] = time.time()
                        rec["_record_id"] = self.records_fetched
                        yield rec

                if self.stream_interval > 0:
                    await asyncio.sleep(self.stream_interval)
        except Exception as e:
            logger.error(f"Kafka error: {e}")
            yield {"_error": str(e), "_timestamp": time.time()}
        finally:
            try:
                await consumer.stop()
            except Exception:
                pass

    def _parse_kafka_url(self) -> Dict[str, Any]:
        raw = self.url.strip()
        use_ssl = raw.lower().startswith("kafka+ssl://")
        normalized = raw.replace("kafka+ssl://", "kafka://", 1)
        parsed = urlparse(normalized)
        query = parse_qs(parsed.query)

        bootstrap = unquote(parsed.netloc or "")
        topic = unquote(parsed.path.lstrip("/") or "")

        if not topic:
            topic = unquote((query.get("topic", [""]) or [""])[0])
        if not bootstrap:
            bootstrap = unquote((query.get("bootstrap_servers", [""]) or [""])[0])
        if not bootstrap:
            bootstrap = unquote((query.get("brokers", [""]) or [""])[0])

        bootstrap_servers = [s.strip() for s in bootstrap.split(",") if s.strip()]
        group_id = (query.get("group_id", ["streaming-dashboard"]) or ["streaming-dashboard"])[0]
        offset_reset = (query.get("offset_reset", ["latest"]) or ["latest"])[0].lower()
        if offset_reset not in {"latest", "earliest"}:
            offset_reset = "latest"

        value_format = (query.get("value", ["json"]) or ["json"])[0].lower()
        if value_format not in {"json", "text"}:
            value_format = "json"

        return {
            "bootstrap_servers": bootstrap_servers,
            "topic": topic,
            "group_id": group_id,
            "offset_reset": offset_reset,
            "value_format": value_format,
            "use_ssl": use_ssl,
        }

    @staticmethod
    def _decode_kafka_value(value: Any, value_format: str = "json") -> Any:
        if value is None:
            return None

        if isinstance(value, (dict, list, int, float, bool)):
            return value

        if isinstance(value, (bytes, bytearray)):
            text = value.decode("utf-8", errors="replace")
        else:
            text = str(value)

        if value_format == "text":
            return text

        try:
            return json.loads(text)
        except Exception:
            return text

    # ── Main entry point ───────────────────────────────────────────────
    async def connect(self) -> AsyncGenerator[Dict[str, Any], None]:
        """Auto-detect source and start streaming."""
        source_type = await self.detect_source_type()
        logger.info(f"Detected source type: {source_type} for URL: {self.url}")

        generators = {
            "csv": self.stream_csv,
            "json_api": self.stream_json_api,
            "websocket": self.stream_websocket,
            "sse": self.stream_sse,
            "generator": self.stream_generator,
            "kafka": self.stream_kafka,
        }
        gen_fn = generators.get(source_type, self.stream_json_api)
        async for record in gen_fn():
            yield record

    def stop(self):
        """Signal the connector to stop streaming."""
        self.is_running = False
        logger.info("StreamConnector stopped.")

    @staticmethod
    def _is_number(s) -> bool:
        try:
            float(s)
            return True
        except (ValueError, TypeError):
            return False
