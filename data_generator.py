"""
Built-in Infinite Data Generator
Generates realistic, never-ending streaming data — updates every second.
Perfect for testing the full pipeline without any external dependency.

Modes:
  - market     : Simulated multi-stock market with prices, volume, bid/ask
  - sensors    : IoT sensor grid (temperature, humidity, pressure, vibration)
  - ecommerce  : Live e-commerce event stream (views, carts, purchases)
  - ipl        : IPL cricket ball-by-ball live match simulation
  - weather    : Multi-city weather station network
  - social     : Social media feed (posts, likes, shares, trending)
  - network    : Network traffic monitor (packets, latency, threats)
  - health     : Fitness & health tracker (heart rate, steps, SpO2)

Each mode produces rich, multi-dimensional data with:
  ✓ Numeric + categorical columns (good for EDA)
  ✓ Trends, seasonality, noise (good for time-series analysis)
  ✓ Correlated features (good for correlation matrix)
  ✓ Occasional anomalies injected (good for anomaly detection)
  ✓ Rare missing values (good for cleaning pipeline)
  ✓ Mixed types (good for ML readiness checks)
"""
import asyncio
import math
import random
import time
import logging
from typing import AsyncGenerator, Dict, Any

logger = logging.getLogger(__name__)

# ─── Random walk / Brownian-motion helper ─────────────────────────────
class PriceWalker:
    """Geometric Brownian Motion simulator for realistic price series."""
    def __init__(self, start: float, drift: float = 0.0001, volatility: float = 0.002):
        self.price = start
        self.drift = drift
        self.vol = volatility

    def step(self) -> float:
        shock = random.gauss(0, 1)
        ret = self.drift + self.vol * shock
        self.price *= (1 + ret)
        self.price = max(self.price, 0.01)  # floor
        return round(self.price, 4)


# ─── MARKET SIMULATOR ─────────────────────────────────────────────────
STOCKS = {
    "AAPL":  {"start": 189.50, "vol": 0.003, "sector": "Technology"},
    "GOOGL": {"start": 141.20, "vol": 0.0035, "sector": "Technology"},
    "TSLA":  {"start": 248.90, "vol": 0.006, "sector": "Automotive"},
    "AMZN":  {"start": 178.30, "vol": 0.004, "sector": "E-Commerce"},
    "MSFT":  {"start": 415.60, "vol": 0.0025, "sector": "Technology"},
    "NFLX":  {"start": 628.40, "vol": 0.005, "sector": "Entertainment"},
    "JPM":   {"start": 198.70, "vol": 0.002, "sector": "Finance"},
    "NVDA":  {"start": 875.30, "vol": 0.007, "sector": "Technology"},
}

def _init_market():
    walkers = {}
    for ticker, info in STOCKS.items():
        walkers[ticker] = PriceWalker(info["start"], volatility=info["vol"])
    return walkers

async def generate_market(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite stock-market-like stream. One record per stock per tick."""
    walkers = _init_market()
    tick = 0
    anomaly_cooldown = 0

    while True:
        tick += 1
        t = time.time()
        hour_of_day = (t % 86400) / 3600  # 0-24

        # Market sentiment oscillates (shared factor → correlated movement)
        sentiment = 0.3 * math.sin(2 * math.pi * hour_of_day / 24) + random.gauss(0, 0.1)

        for ticker, walker in walkers.items():
            info = STOCKS[ticker]

            # Inject sentiment drift for correlation between stocks
            walker.drift = 0.0001 + 0.0005 * sentiment

            price = walker.step()

            # Volume (correlated with volatility)
            base_vol = random.randint(10_000, 500_000)
            volume = int(base_vol * (1 + abs(sentiment) * 2))

            # Bid / Ask spread
            spread = round(price * random.uniform(0.0005, 0.003), 4)
            bid = round(price - spread / 2, 4)
            ask = round(price + spread / 2, 4)

            # Technical indicators
            rsi = min(100, max(0, 50 + sentiment * 30 + random.gauss(0, 8)))
            macd = round(sentiment * 2 + random.gauss(0, 0.5), 4)

            record = {
                "ticker":       ticker,
                "price":        price,
                "bid":          bid,
                "ask":          ask,
                "spread":       spread,
                "volume":       volume,
                "change_pct":   round((price - info["start"]) / info["start"] * 100, 4),
                "rsi":          round(rsi, 2),
                "macd":         round(macd, 4),
                "sector":       info["sector"],
                "sentiment":    round(sentiment, 4),
                "market_cap_B": round(price * random.uniform(0.5, 3.0), 2),
                "pe_ratio":     round(random.uniform(10, 60), 2),
                "tick":         tick,
            }

            # ── Inject anomaly (~2% chance, but not too often)
            if anomaly_cooldown <= 0 and random.random() < 0.02:
                anomaly_type = random.choice(["spike", "crash", "volume_surge"])
                if anomaly_type == "spike":
                    record["price"] = round(price * random.uniform(1.05, 1.15), 4)
                    record["_anomaly_injected"] = "price_spike"
                elif anomaly_type == "crash":
                    record["price"] = round(price * random.uniform(0.85, 0.95), 4)
                    record["_anomaly_injected"] = "price_crash"
                else:
                    record["volume"] = volume * random.randint(5, 20)
                    record["_anomaly_injected"] = "volume_surge"
                anomaly_cooldown = random.randint(10, 30)
            anomaly_cooldown -= 1

            # ── Rare missing value (~1% chance per field)
            if random.random() < 0.01:
                drop_field = random.choice(["rsi", "macd", "pe_ratio", "volume"])
                record[drop_field] = None

            record["_timestamp"] = time.time()
            record["_record_id"] = tick * len(walkers) + list(walkers).index(ticker)
            yield record

        await asyncio.sleep(interval)


# ─── IoT SENSOR SIMULATOR ─────────────────────────────────────────────
SENSORS = {
    "sensor_A1": {"location": "Factory_Floor", "type": "temperature", "base": 72.0},
    "sensor_A2": {"location": "Factory_Floor", "type": "humidity",    "base": 45.0},
    "sensor_B1": {"location": "Server_Room",   "type": "temperature", "base": 65.0},
    "sensor_B2": {"location": "Server_Room",   "type": "humidity",    "base": 30.0},
    "sensor_C1": {"location": "Warehouse",     "type": "pressure",    "base": 1013.0},
    "sensor_C2": {"location": "Warehouse",     "type": "vibration",   "base": 0.05},
}

async def generate_sensors(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite IoT sensor data stream."""
    tick = 0
    while True:
        tick += 1
        t = time.time()
        hour = (t % 86400) / 3600

        # Shared environmental factor (e.g., day/night temperature cycle)
        day_cycle = math.sin(2 * math.pi * hour / 24) * 5

        for sid, info in SENSORS.items():
            base = info["base"]
            loc = info["location"]
            stype = info["type"]

            # Seasonal drift + random noise
            if stype == "temperature":
                value = base + day_cycle + random.gauss(0, 1.5)
            elif stype == "humidity":
                value = base - day_cycle * 0.5 + random.gauss(0, 3)
                value = max(0, min(100, value))
            elif stype == "pressure":
                value = base + random.gauss(0, 2) + math.sin(tick / 100) * 3
            elif stype == "vibration":
                value = abs(base + random.gauss(0, 0.02))
            else:
                value = base + random.gauss(0, 1)

            battery = max(0, min(100, 95 - tick * 0.001 + random.gauss(0, 0.5)))
            signal_strength = max(-100, min(-20, -50 + random.gauss(0, 8)))

            record = {
                "sensor_id":        sid,
                "location":         loc,
                "sensor_type":      stype,
                "value":            round(value, 3),
                "unit":             {"temperature": "°F", "humidity": "%", "pressure": "hPa", "vibration": "g"}.get(stype, ""),
                "battery_pct":      round(battery, 1),
                "signal_dbm":       round(signal_strength, 1),
                "status":           random.choices(["OK", "WARNING", "CRITICAL"], weights=[90, 8, 2])[0],
                "firmware":         random.choice(["v2.1.0", "v2.1.1", "v2.2.0-beta"]),
                "tick":             tick,
            }

            # Anomaly injection (~3%)
            if random.random() < 0.03:
                if stype == "temperature":
                    record["value"] = round(value + random.choice([-25, 25, 35]), 3)
                    record["_anomaly_injected"] = "temp_extreme"
                elif stype == "vibration":
                    record["value"] = round(value * random.uniform(10, 50), 3)
                    record["_anomaly_injected"] = "vibration_spike"
                else:
                    record["value"] = round(value * random.uniform(1.5, 3.0), 3)
                    record["_anomaly_injected"] = "sensor_drift"

            # Rare missing
            if random.random() < 0.01:
                record[random.choice(["battery_pct", "signal_dbm", "value"])] = None

            record["_timestamp"] = time.time()
            record["_record_id"] = tick * len(SENSORS) + list(SENSORS).index(sid)
            yield record

        await asyncio.sleep(interval)


# ─── E-COMMERCE EVENT SIMULATOR ───────────────────────────────────────
PRODUCTS = [
    {"id": "P001", "name": "Wireless Headphones", "category": "Electronics", "base_price": 79.99},
    {"id": "P002", "name": "Running Shoes",       "category": "Sports",      "base_price": 129.99},
    {"id": "P003", "name": "Coffee Maker",         "category": "Kitchen",     "base_price": 49.99},
    {"id": "P004", "name": "Laptop Stand",          "category": "Office",      "base_price": 34.99},
    {"id": "P005", "name": "Yoga Mat",              "category": "Sports",      "base_price": 24.99},
    {"id": "P006", "name": "Smart Watch",           "category": "Electronics", "base_price": 249.99},
    {"id": "P007", "name": "Desk Lamp",             "category": "Office",      "base_price": 39.99},
    {"id": "P008", "name": "Protein Powder",        "category": "Health",      "base_price": 44.99},
]
REGIONS = ["North America", "Europe", "Asia Pacific", "Latin America", "Middle East"]
DEVICES = ["mobile", "desktop", "tablet"]
EVENT_TYPES = ["page_view", "add_to_cart", "purchase", "remove_from_cart", "wishlist"]

async def generate_ecommerce(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite e-commerce event stream."""
    tick = 0
    user_counter = 1000

    while True:
        tick += 1
        t = time.time()
        hour = (t % 86400) / 3600

        # Traffic varies by hour (peak at noon & evening)
        traffic_factor = 1 + 0.5 * math.sin(2 * math.pi * (hour - 6) / 24)

        # Generate 1-3 events per tick (simulates bursty traffic)
        n_events = max(1, int(random.gauss(2 * traffic_factor, 0.8)))
        for _ in range(n_events):
            product = random.choice(PRODUCTS)
            event = random.choices(EVENT_TYPES, weights=[50, 25, 10, 10, 5])[0]
            region = random.choice(REGIONS)
            device = random.choices(DEVICES, weights=[55, 35, 10])[0]

            # Price can have discounts
            discount = random.choice([0, 0, 0, 0.1, 0.15, 0.2, 0.3])
            price = round(product["base_price"] * (1 - discount), 2)
            quantity = random.choices([1, 2, 3, 4, 5], weights=[60, 20, 10, 5, 5])[0] if event == "purchase" else 0
            revenue = round(price * quantity, 2) if event == "purchase" else 0

            user_counter += random.randint(0, 1)
            session_dur = round(random.expovariate(1 / 300), 1)  # avg 5-min session

            record = {
                "event_type":       event,
                "product_id":       product["id"],
                "product_name":     product["name"],
                "category":         product["category"],
                "price":            price,
                "discount_pct":     int(discount * 100),
                "quantity":         quantity,
                "revenue":          revenue,
                "region":           region,
                "device":           device,
                "user_id":          f"U{user_counter}",
                "session_duration": session_dur,
                "page_load_ms":     round(random.gauss(800, 200), 0),
                "is_returning":     random.choices([True, False], weights=[40, 60])[0],
                "tick":             tick,
            }

            # Anomaly: flash sale surge or bot traffic
            if random.random() < 0.02:
                record["quantity"] = random.randint(50, 200)
                record["revenue"] = round(price * record["quantity"], 2)
                record["_anomaly_injected"] = "bulk_purchase"
            if random.random() < 0.015:
                record["page_load_ms"] = round(random.uniform(5000, 15000), 0)
                record["_anomaly_injected"] = "slow_response"

            # Rare null
            if random.random() < 0.01:
                record[random.choice(["session_duration", "page_load_ms", "region"])] = None

            record["_timestamp"] = time.time()
            record["_record_id"] = tick * 1000 + _
            yield record

        await asyncio.sleep(interval)


# ═══════════════════════════════════════════════════════════════════════
# ─── IPL CRICKET BALL-BY-BALL SIMULATOR ────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════
IPL_TEAMS = [
    {"name": "Mumbai Indians",           "short": "MI",  "home": "Mumbai"},
    {"name": "Chennai Super Kings",      "short": "CSK", "home": "Chennai"},
    {"name": "Royal Challengers Bangalore", "short": "RCB", "home": "Bangalore"},
    {"name": "Kolkata Knight Riders",    "short": "KKR", "home": "Kolkata"},
    {"name": "Delhi Capitals",           "short": "DC",  "home": "Delhi"},
    {"name": "Rajasthan Royals",         "short": "RR",  "home": "Jaipur"},
    {"name": "Sunrisers Hyderabad",      "short": "SRH", "home": "Hyderabad"},
    {"name": "Punjab Kings",             "short": "PBKS","home": "Mohali"},
    {"name": "Gujarat Titans",           "short": "GT",  "home": "Ahmedabad"},
    {"name": "Lucknow Super Giants",     "short": "LSG", "home": "Lucknow"},
]

IPL_BATSMEN = {
    "MI":  ["Rohit Sharma", "Ishan Kishan", "Suryakumar Yadav", "Tilak Varma", "Tim David"],
    "CSK": ["Ruturaj Gaikwad", "Devon Conway", "Shivam Dube", "Ravindra Jadeja", "MS Dhoni"],
    "RCB": ["Virat Kohli", "Faf du Plessis", "Glenn Maxwell", "Rajat Patidar", "Dinesh Karthik"],
    "KKR": ["Shreyas Iyer", "Venkatesh Iyer", "Nitish Rana", "Andre Russell", "Rinku Singh"],
    "DC":  ["David Warner", "Prithvi Shaw", "Rishabh Pant", "Axar Patel", "Mitchell Marsh"],
    "RR":  ["Yashasvi Jaiswal", "Jos Buttler", "Sanju Samson", "Shimron Hetmyer", "Riyan Parag"],
    "SRH": ["Travis Head", "Abhishek Sharma", "Heinrich Klaasen", "Aiden Markram", "Nitish Reddy"],
    "PBKS":["Shikhar Dhawan", "Jonny Bairstow", "Liam Livingstone", "Sam Curran", "Jitesh Sharma"],
    "GT":  ["Shubman Gill", "Wriddhiman Saha", "Hardik Pandya", "David Miller", "Rahul Tewatia"],
    "LSG": ["KL Rahul", "Quinton de Kock", "Marcus Stoinis", "Ayush Badoni", "Nicholas Pooran"],
}

IPL_BOWLERS = {
    "MI":  ["Jasprit Bumrah", "Piyush Chawla", "Akash Madhwal"],
    "CSK": ["Deepak Chahar", "Matheesha Pathirana", "Tushar Deshpande"],
    "RCB": ["Mohammed Siraj", "Wanindu Hasaranga", "Harshal Patel"],
    "KKR": ["Sunil Narine", "Varun Chakravarthy", "Mitchell Starc"],
    "DC":  ["Anrich Nortje", "Kuldeep Yadav", "Ishant Sharma"],
    "RR":  ["Trent Boult", "Yuzvendra Chahal", "Ravichandran Ashwin"],
    "SRH": ["Bhuvneshwar Kumar", "T Natarajan", "Umran Malik"],
    "PBKS":["Arshdeep Singh", "Kagiso Rabada", "Rahul Chahar"],
    "GT":  ["Mohammed Shami", "Rashid Khan", "Noor Ahmad"],
    "LSG": ["Mark Wood", "Ravi Bishnoi", "Naveen-ul-Haq"],
}

IPL_VENUES = [
    "Wankhede Stadium, Mumbai", "M. A. Chidambaram Stadium, Chennai",
    "M. Chinnaswamy Stadium, Bangalore", "Eden Gardens, Kolkata",
    "Arun Jaitley Stadium, Delhi", "Sawai Mansingh Stadium, Jaipur",
    "Rajiv Gandhi Intl. Stadium, Hyderabad", "IS Bindra Stadium, Mohali",
    "Narendra Modi Stadium, Ahmedabad", "BRSABV Ekana Stadium, Lucknow",
]

SHOT_TYPES = ["drive", "pull", "cut", "sweep", "loft", "flick", "defend", "edge", "scoop", "reverse sweep"]
BOWLING_TYPES = ["fast", "fast-medium", "medium", "off-spin", "leg-spin", "left-arm spin"]
DISMISSAL_TYPES = ["bowled", "caught", "lbw", "run out", "stumped", "caught & bowled", "hit wicket"]


class IPLMatchState:
    """Tracks the evolving state of one infinite IPL match simulation."""
    def __init__(self):
        self.match_number = 0
        self._new_match()

    def _new_match(self):
        self.match_number += 1
        teams = random.sample(IPL_TEAMS, 2)
        self.batting_team = teams[0]
        self.bowling_team = teams[1]
        self.venue = random.choice(IPL_VENUES)
        self.innings = 1
        self.over = 0
        self.ball = 0
        self.total_runs = 0
        self.wickets = 0
        self.extras = 0
        self.target = None  # set after 1st innings
        self.partnership_runs = 0
        self.partnership_balls = 0
        self.run_rate = 0.0
        self.batsman_idx = 0
        self.bowler_idx = 0
        self._batsmen = IPL_BATSMEN[self.batting_team["short"]]
        self._bowlers = IPL_BOWLERS[self.bowling_team["short"]]

    def next_ball(self) -> dict:
        """Simulate one ball and return the record."""
        self.ball += 1
        if self.ball > 6:
            self.ball = 1
            self.over += 1
            self.bowler_idx = (self.bowler_idx + 1) % len(self._bowlers)

        batsman = self._batsmen[self.batsman_idx % len(self._batsmen)]
        bowler = self._bowlers[self.bowler_idx % len(self._bowlers)]

        # Realistic run distribution for T20
        is_wicket = random.random() < 0.05  # ~5% chance per ball
        is_extra = random.random() < 0.04   # ~4% extras

        if is_extra:
            extra_type = random.choices(["wide", "no-ball", "bye", "leg-bye"], weights=[50, 25, 15, 10])[0]
            extra_runs = 1 if extra_type in ("wide", "no-ball") else random.choice([0, 1])
            runs = extra_runs
            self.extras += runs
        else:
            extra_type = None
            if is_wicket:
                runs = random.choices([0, 1, 2], weights=[70, 20, 10])[0]
            else:
                # T20 run distribution weighted realistically
                runs = random.choices([0, 1, 2, 3, 4, 6], weights=[30, 30, 15, 3, 15, 7])[0]

        self.total_runs += runs
        self.partnership_runs += runs
        self.partnership_balls += 1
        overs_bowled = self.over + self.ball / 6
        self.run_rate = round(self.total_runs / max(overs_bowled, 0.1), 2)

        # Win probability based on match situation
        if self.innings == 2 and self.target:
            runs_needed = self.target - self.total_runs
            balls_left = max(1, (20 - self.over) * 6 - self.ball)
            required_rr = round(runs_needed / (balls_left / 6), 2)
            win_prob = round(max(0, min(100, 50 + (self.run_rate - required_rr) * 15 - self.wickets * 5)), 1)
        else:
            projected = int(self.run_rate * 20)
            win_prob = round(max(10, min(90, 50 + (projected - 160) * 0.3 - self.wickets * 4)), 1)
            required_rr = 0.0
            runs_needed = 0

        record = {
            "match_id":          f"IPL2026_M{self.match_number:03d}",
            "batting_team":      self.batting_team["short"],
            "bowling_team":      self.bowling_team["short"],
            "venue":             self.venue,
            "innings":           self.innings,
            "over":              self.over,
            "ball":              self.ball,
            "over_ball":         round(self.over + self.ball / 10, 1),
            "batsman":           batsman,
            "bowler":            bowler,
            "runs":              runs,
            "total_runs":        self.total_runs,
            "wickets":           self.wickets,
            "extras":            self.extras,
            "extra_type":        extra_type,
            "is_boundary":       runs in (4, 6),
            "is_six":            runs == 6,
            "is_dot":            runs == 0 and not is_extra,
            "shot_type":         random.choice(SHOT_TYPES),
            "bowl_speed_kph":    round(random.gauss(135, 12), 1),
            "bowl_type":         random.choice(BOWLING_TYPES),
            "run_rate":          self.run_rate,
            "partnership_runs":  self.partnership_runs,
            "partnership_balls": self.partnership_balls,
            "win_probability":   win_prob,
            "target":            self.target or 0,
            "required_rr":       required_rr,
            "runs_needed":       runs_needed,
        }

        # Handle wicket
        dismissal = None
        if is_wicket and not is_extra:
            self.wickets += 1
            dismissal = random.choice(DISMISSAL_TYPES)
            self.batsman_idx += 1
            self.partnership_runs = 0
            self.partnership_balls = 0
        record["is_wicket"] = is_wicket and not is_extra
        record["dismissal_type"] = dismissal

        # Anomaly: extremely fast ball or absurd scoring
        if random.random() < 0.02:
            record["bowl_speed_kph"] = round(random.uniform(155, 165), 1)
            record["_anomaly_injected"] = "extreme_pace"

        # Rare null
        if random.random() < 0.01:
            record[random.choice(["bowl_speed_kph", "shot_type", "bowl_type"])] = None

        # Check innings / match end
        if self.over >= 20 or self.wickets >= 10:
            if self.innings == 1:
                self.target = self.total_runs + 1
                # Switch innings
                self.innings = 2
                self.batting_team, self.bowling_team = self.bowling_team, self.batting_team
                self._batsmen = IPL_BATSMEN[self.batting_team["short"]]
                self._bowlers = IPL_BOWLERS[self.bowling_team["short"]]
                self.over = 0
                self.ball = 0
                self.total_runs = 0
                self.wickets = 0
                self.extras = 0
                self.partnership_runs = 0
                self.partnership_balls = 0
                self.batsman_idx = 0
                self.bowler_idx = 0
                record["event"] = "innings_break"
            else:
                record["event"] = "match_over"
                self._new_match()
        elif self.innings == 2 and self.target and self.total_runs >= self.target:
            record["event"] = "match_won"
            record["winner"] = self.batting_team["short"]
            self._new_match()
        else:
            record["event"] = "ball"

        return record


async def generate_ipl(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite IPL cricket ball-by-ball stream. Never-ending matches."""
    state = IPLMatchState()
    seq = 0
    while True:
        seq += 1
        record = state.next_ball()
        record["_timestamp"] = time.time()
        record["_record_id"] = seq
        yield record
        await asyncio.sleep(interval)


# ═══════════════════════════════════════════════════════════════════════
# ─── MULTI-CITY WEATHER STATION NETWORK ────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════
WEATHER_CITIES = {
    "Mumbai":     {"lat": 19.08, "lon": 72.88, "base_temp": 30, "humidity_base": 75, "coastal": True},
    "Delhi":      {"lat": 28.61, "lon": 77.21, "base_temp": 28, "humidity_base": 50, "coastal": False},
    "Bangalore":  {"lat": 12.97, "lon": 77.59, "base_temp": 25, "humidity_base": 60, "coastal": False},
    "Chennai":    {"lat": 13.08, "lon": 80.27, "base_temp": 31, "humidity_base": 70, "coastal": True},
    "Kolkata":    {"lat": 22.57, "lon": 88.36, "base_temp": 29, "humidity_base": 72, "coastal": False},
    "Hyderabad":  {"lat": 17.39, "lon": 78.49, "base_temp": 27, "humidity_base": 55, "coastal": False},
    "New York":   {"lat": 40.71, "lon":-74.01, "base_temp": 15, "humidity_base": 60, "coastal": True},
    "London":     {"lat": 51.51, "lon": -0.13, "base_temp": 12, "humidity_base": 75, "coastal": False},
    "Tokyo":      {"lat": 35.68, "lon":139.69, "base_temp": 18, "humidity_base": 65, "coastal": True},
    "Sydney":     {"lat":-33.87, "lon":151.21, "base_temp": 22, "humidity_base": 62, "coastal": True},
}

WEATHER_CONDITIONS = ["Clear", "Partly Cloudy", "Cloudy", "Light Rain", "Heavy Rain",
                      "Thunderstorm", "Fog", "Haze", "Drizzle", "Windy"]
WIND_DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]

async def generate_weather(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite multi-city weather stream with realistic patterns."""
    tick = 0
    # Each city has slowly drifting pressure & wind
    pressure_walk = {c: PriceWalker(1013.25, drift=0, volatility=0.0003) for c in WEATHER_CITIES}
    aqi_walk = {c: PriceWalker(random.uniform(40, 120), drift=0, volatility=0.005) for c in WEATHER_CITIES}

    while True:
        tick += 1
        t = time.time()
        hour = (t % 86400) / 3600

        for city, info in WEATHER_CITIES.items():
            # Day-night temperature cycle (peaks at 14:00, min at 05:00)
            day_offset = 8 * math.sin(2 * math.pi * (hour - 5) / 24)
            # Slow seasonal shift
            seasonal = 3 * math.sin(2 * math.pi * tick / 86400)

            temp_c = info["base_temp"] + day_offset + seasonal + random.gauss(0, 1.2)
            temp_f = round(temp_c * 9 / 5 + 32, 1)
            temp_c = round(temp_c, 1)

            # Humidity inversely correlated with temperature
            humidity = info["humidity_base"] - day_offset * 1.5 + random.gauss(0, 4)
            humidity = round(max(10, min(100, humidity)), 1)

            # Dew point (approximation)
            dew_point = round(temp_c - (100 - humidity) / 5, 1)

            # Pressure random walk
            pressure = round(pressure_walk[city].step(), 1)
            pressure = max(980, min(1040, pressure))

            # Wind
            wind_speed = round(abs(random.gauss(12, 6) + (3 if info["coastal"] else 0)), 1)
            wind_gust = round(wind_speed * random.uniform(1.2, 2.0), 1)
            wind_dir = random.choice(WIND_DIRS)

            # Condition based on humidity + pressure
            if humidity > 85 and pressure < 1005:
                condition = random.choices(["Heavy Rain", "Thunderstorm", "Light Rain"], weights=[40, 30, 30])[0]
            elif humidity > 70:
                condition = random.choices(["Cloudy", "Light Rain", "Drizzle", "Partly Cloudy"], weights=[35, 25, 20, 20])[0]
            elif humidity < 40:
                condition = random.choices(["Clear", "Windy", "Haze"], weights=[60, 20, 20])[0]
            else:
                condition = random.choices(WEATHER_CONDITIONS, weights=[20, 20, 15, 10, 5, 3, 7, 8, 7, 5])[0]

            # Visibility
            if condition in ("Fog", "Heavy Rain", "Thunderstorm"):
                visibility_km = round(random.uniform(0.5, 3), 1)
            elif condition in ("Haze", "Drizzle"):
                visibility_km = round(random.uniform(3, 7), 1)
            else:
                visibility_km = round(random.uniform(8, 15), 1)

            # UV Index (daytime only)
            if 6 < hour < 18:
                uv_index = round(max(0, random.gauss(6, 2) * math.sin(math.pi * (hour - 6) / 12)), 1)
            else:
                uv_index = 0

            # AQI drift
            aqi_raw = aqi_walk[city].step()
            aqi = int(max(10, min(500, aqi_raw)))
            aqi_category = (
                "Good" if aqi <= 50 else
                "Moderate" if aqi <= 100 else
                "Unhealthy for Sensitive" if aqi <= 150 else
                "Unhealthy" if aqi <= 200 else
                "Very Unhealthy" if aqi <= 300 else "Hazardous"
            )

            # Rain amount
            rainfall_mm = round(random.uniform(0.5, 15), 1) if "Rain" in condition or condition == "Thunderstorm" else 0.0

            record = {
                "city":           city,
                "latitude":       info["lat"],
                "longitude":      info["lon"],
                "temp_celsius":   temp_c,
                "temp_fahrenheit":temp_f,
                "feels_like_c":   round(temp_c + random.gauss(0, 1.5), 1),
                "humidity_pct":   humidity,
                "dew_point_c":    dew_point,
                "pressure_hpa":   pressure,
                "wind_speed_kph": wind_speed,
                "wind_gust_kph":  wind_gust,
                "wind_direction": wind_dir,
                "condition":      condition,
                "visibility_km":  visibility_km,
                "uv_index":       uv_index,
                "cloud_cover_pct":round(max(0, min(100, humidity * 1.1 + random.gauss(0, 10))), 0),
                "rainfall_mm":    rainfall_mm,
                "aqi":            aqi,
                "aqi_category":   aqi_category,
                "is_coastal":     info["coastal"],
                "tick":           tick,
            }

            # Anomaly: heat wave, cold snap, storm
            if random.random() < 0.02:
                anom = random.choice(["heat_wave", "cold_snap", "storm_surge"])
                if anom == "heat_wave":
                    record["temp_celsius"] = round(temp_c + random.uniform(8, 15), 1)
                    record["temp_fahrenheit"] = round(record["temp_celsius"] * 9 / 5 + 32, 1)
                elif anom == "cold_snap":
                    record["temp_celsius"] = round(temp_c - random.uniform(10, 18), 1)
                    record["temp_fahrenheit"] = round(record["temp_celsius"] * 9 / 5 + 32, 1)
                else:
                    record["wind_speed_kph"] = round(wind_speed * random.uniform(3, 6), 1)
                    record["wind_gust_kph"] = round(record["wind_speed_kph"] * 1.5, 1)
                record["_anomaly_injected"] = anom

            # Rare null
            if random.random() < 0.01:
                record[random.choice(["uv_index", "visibility_km", "aqi", "wind_gust_kph"])] = None

            record["_timestamp"] = time.time()
            record["_record_id"] = tick * len(WEATHER_CITIES) + list(WEATHER_CITIES).index(city)
            yield record

        await asyncio.sleep(interval)


# ═══════════════════════════════════════════════════════════════════════
# ─── SOCIAL MEDIA FEED SIMULATOR ──────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════
SOCIAL_PLATFORMS = ["Twitter", "Instagram", "Reddit", "YouTube", "TikTok", "LinkedIn"]
TOPICS = ["Technology", "Sports", "IPL2026", "Politics", "Entertainment", "Science",
          "Finance", "Health", "Gaming", "Travel", "Food", "Education", "Crypto", "AI"]
SENTIMENTS = ["positive", "negative", "neutral"]
LANGUAGES = ["en", "hi", "es", "fr", "ja", "pt", "de", "ar"]
POST_TYPES = ["text", "image", "video", "link", "poll", "story", "reel"]

async def generate_social(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite social media event stream."""
    tick = 0
    trending_scores = {t: random.uniform(10, 80) for t in TOPICS}

    while True:
        tick += 1
        t = time.time()
        hour = (t % 86400) / 3600

        # Social media activity peaks in evening (19:00-23:00)
        activity = 1 + 0.6 * math.sin(2 * math.pi * (hour - 7) / 24)

        # Update trending scores with drift
        for topic in TOPICS:
            trending_scores[topic] += random.gauss(0, 2)
            trending_scores[topic] = max(0, min(100, trending_scores[topic]))
            # Random viral spike
            if random.random() < 0.005:
                trending_scores[topic] = min(100, trending_scores[topic] + random.uniform(20, 40))

        n_posts = max(1, int(random.gauss(3 * activity, 1)))
        for i in range(n_posts):
            platform = random.choices(SOCIAL_PLATFORMS, weights=[30, 25, 15, 15, 10, 5])[0]
            topic = random.choices(TOPICS, weights=[trending_scores[t] for t in TOPICS])[0]
            sentiment = random.choices(SENTIMENTS, weights=[45, 20, 35])[0]
            post_type = random.choices(POST_TYPES, weights=[30, 25, 20, 10, 5, 5, 5])[0]

            # Engagement metrics — correlated with trending score
            trend_boost = trending_scores[topic] / 50
            likes = int(abs(random.gauss(50 * trend_boost, 30 * trend_boost)))
            shares = int(likes * random.uniform(0.05, 0.3))
            comments = int(likes * random.uniform(0.02, 0.15))
            views = int(likes * random.uniform(5, 50))

            followers = random.choices(
                [random.randint(50, 1000), random.randint(1000, 50000),
                 random.randint(50000, 500000), random.randint(500000, 10000000)],
                weights=[50, 30, 15, 5]
            )[0]

            # Verified accounts more likely with more followers
            is_verified = followers > 100000 or random.random() < 0.05

            record = {
                "platform":         platform,
                "post_type":        post_type,
                "topic":            topic,
                "trending_score":   round(trending_scores[topic], 1),
                "sentiment":        sentiment,
                "sentiment_score":  round(random.gauss(0.6 if sentiment == "positive" else (-0.5 if sentiment == "negative" else 0.05), 0.15), 3),
                "likes":            likes,
                "shares":           shares,
                "comments":         comments,
                "views":            views,
                "engagement_rate":  round((likes + shares + comments) / max(views, 1) * 100, 2),
                "followers":        followers,
                "is_verified":      is_verified,
                "language":         random.choices(LANGUAGES, weights=[40, 15, 10, 8, 7, 7, 7, 6])[0],
                "has_media":        post_type in ("image", "video", "reel"),
                "hour_of_day":      round(hour, 1),
                "activity_index":   round(activity, 3),
                "tick":             tick,
            }

            # Anomaly: viral explosion or bot farm
            if random.random() < 0.02:
                anom = random.choice(["viral_post", "bot_farm"])
                if anom == "viral_post":
                    record["likes"] *= random.randint(50, 500)
                    record["shares"] *= random.randint(20, 100)
                    record["views"] *= random.randint(100, 1000)
                else:
                    record["likes"] = random.randint(10000, 100000)
                    record["comments"] = random.randint(5000, 50000)
                    record["sentiment_score"] = round(random.uniform(-1, -0.8), 3)
                record["_anomaly_injected"] = anom

            if random.random() < 0.01:
                record[random.choice(["sentiment_score", "engagement_rate", "views"])] = None

            record["_timestamp"] = time.time()
            record["_record_id"] = tick * 1000 + i
            yield record

        await asyncio.sleep(interval)


# ═══════════════════════════════════════════════════════════════════════
# ─── NETWORK TRAFFIC MONITOR ──────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════
SERVERS = ["web-prod-01", "web-prod-02", "api-prod-01", "api-prod-02",
           "db-primary", "db-replica", "cache-01", "cdn-edge-01"]
PROTOCOLS = ["HTTP", "HTTPS", "TCP", "UDP", "DNS", "SSH", "FTP", "MQTT"]
HTTP_METHODS = ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]
STATUS_CODES = [200, 200, 200, 200, 201, 204, 301, 302, 400, 401, 403, 404, 404, 500, 502, 503]
THREAT_TYPES = ["none", "none", "none", "none", "port_scan", "brute_force",
                "sql_injection", "xss", "ddos", "malware_download"]
SOURCE_COUNTRIES = ["US", "IN", "CN", "DE", "BR", "JP", "RU", "GB", "FR", "KR", "AU", "NG"]

async def generate_network(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite network traffic monitoring stream."""
    tick = 0
    # Baseline bandwidth per server
    bw_walkers = {s: PriceWalker(random.uniform(200, 800), drift=0, volatility=0.003) for s in SERVERS}

    while True:
        tick += 1
        t = time.time()
        hour = (t % 86400) / 3600
        # Traffic pattern: peaks at business hours
        load_factor = 1 + 0.5 * math.sin(2 * math.pi * (hour - 3) / 24)

        for server in SERVERS:
            is_db = "db" in server
            is_web = "web" in server or "api" in server

            # Requests per second
            rps = int(abs(random.gauss(500 * load_factor if is_web else 100 * load_factor, 80)))

            # Latency (ms) — correlated with load
            base_latency = 5 if is_db else 25
            latency_ms = round(abs(base_latency + load_factor * 8 + random.gauss(0, 5)), 2)
            p99_latency = round(latency_ms * random.uniform(2.5, 5.0), 2)

            # Bandwidth
            bandwidth_mbps = round(max(1, bw_walkers[server].step()), 1)

            # Packet metrics
            packets_in = int(rps * random.uniform(2, 8))
            packets_out = int(packets_in * random.uniform(0.8, 3.0))
            packet_loss = round(random.uniform(0, 0.5) if random.random() > 0.05 else random.uniform(1, 8), 3)

            # Error rate
            error_rate = round(max(0, random.gauss(0.5, 0.3) + load_factor * 0.2), 2)

            # Connections
            active_conns = int(rps * random.uniform(0.3, 1.5))

            # CPU / memory for the server
            cpu_pct = round(max(0, min(100, 30 * load_factor + random.gauss(0, 8))), 1)
            mem_pct = round(max(10, min(95, 45 + random.gauss(0, 5))), 1)

            # Security
            threat = random.choices(THREAT_TYPES, weights=[20, 20, 20, 20, 4, 3, 3, 3, 4, 3])[0]
            threat_severity = ("none" if threat == "none" else
                               random.choices(["low", "medium", "high", "critical"], weights=[30, 35, 25, 10])[0])

            record = {
                "server":           server,
                "protocol":         random.choices(PROTOCOLS, weights=[20, 35, 15, 10, 8, 5, 2, 5])[0],
                "http_method":      random.choice(HTTP_METHODS) if is_web else None,
                "status_code":      random.choice(STATUS_CODES) if is_web else None,
                "rps":              rps,
                "latency_ms":       latency_ms,
                "p99_latency_ms":   p99_latency,
                "bandwidth_mbps":   bandwidth_mbps,
                "packets_in":       packets_in,
                "packets_out":      packets_out,
                "packet_loss_pct":  packet_loss,
                "error_rate_pct":   error_rate,
                "active_connections": active_conns,
                "cpu_pct":          cpu_pct,
                "memory_pct":       mem_pct,
                "source_country":   random.choice(SOURCE_COUNTRIES),
                "threat_type":      threat,
                "threat_severity":  threat_severity,
                "is_encrypted":     random.random() > 0.15,
                "load_factor":      round(load_factor, 3),
                "tick":             tick,
            }

            # Anomaly: DDoS, server overload, massive packet loss
            if random.random() < 0.02:
                anom = random.choice(["ddos_attack", "server_overload", "network_outage"])
                if anom == "ddos_attack":
                    record["rps"] = rps * random.randint(10, 100)
                    record["packets_in"] = packets_in * random.randint(20, 200)
                    record["threat_type"] = "ddos"
                    record["threat_severity"] = "critical"
                elif anom == "server_overload":
                    record["cpu_pct"] = round(random.uniform(95, 100), 1)
                    record["latency_ms"] = round(latency_ms * random.uniform(10, 50), 2)
                    record["error_rate_pct"] = round(random.uniform(15, 60), 2)
                else:
                    record["packet_loss_pct"] = round(random.uniform(30, 80), 3)
                    record["active_connections"] = 0
                record["_anomaly_injected"] = anom

            if random.random() < 0.01:
                record[random.choice(["latency_ms", "bandwidth_mbps", "cpu_pct"])] = None

            record["_timestamp"] = time.time()
            record["_record_id"] = tick * len(SERVERS) + SERVERS.index(server)
            yield record

        await asyncio.sleep(interval)


# ═══════════════════════════════════════════════════════════════════════
# ─── FITNESS & HEALTH TRACKER ─────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════
USERS = [
    {"id": "U001", "name": "Aarav Sharma",   "age": 28, "gender": "M", "base_hr": 68,  "fit_level": 0.8},
    {"id": "U002", "name": "Priya Patel",    "age": 34, "gender": "F", "base_hr": 72,  "fit_level": 0.7},
    {"id": "U003", "name": "Rahul Singh",    "age": 45, "gender": "M", "base_hr": 76,  "fit_level": 0.5},
    {"id": "U004", "name": "Sneha Reddy",    "age": 22, "gender": "F", "base_hr": 65,  "fit_level": 0.9},
    {"id": "U005", "name": "Vikram Mehta",   "age": 55, "gender": "M", "base_hr": 80,  "fit_level": 0.4},
    {"id": "U006", "name": "Ananya Gupta",   "age": 31, "gender": "F", "base_hr": 70,  "fit_level": 0.75},
]

ACTIVITIES = ["resting", "walking", "running", "cycling", "sleeping", "exercising", "yoga", "swimming"]

async def generate_health(interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Infinite health & fitness tracker stream."""
    tick = 0
    # Persistent step counters per user
    step_counters = {u["id"]: 0 for u in USERS}
    calorie_counters = {u["id"]: 0.0 for u in USERS}

    while True:
        tick += 1
        t = time.time()
        hour = (t % 86400) / 3600

        for user in USERS:
            uid = user["id"]
            base_hr = user["base_hr"]
            fit = user["fit_level"]

            # Activity depends on time of day
            if 23 < hour or hour < 6:
                activity = "sleeping"
            elif 6 <= hour < 7:
                activity = random.choices(["yoga", "running", "walking", "resting"], weights=[30, 30, 20, 20])[0]
            elif 7 <= hour < 9:
                activity = random.choices(["walking", "cycling", "exercising", "resting"], weights=[30, 20, 20, 30])[0]
            elif 17 <= hour < 19:
                activity = random.choices(["running", "cycling", "swimming", "exercising", "walking"], weights=[25, 20, 10, 25, 20])[0]
            else:
                activity = random.choices(["resting", "walking"], weights=[70, 30])[0]

            # Heart rate varies by activity
            activity_hr_boost = {
                "sleeping": -10, "resting": 0, "walking": 20, "running": 60,
                "cycling": 50, "exercising": 55, "yoga": 10, "swimming": 45
            }
            hr = base_hr + activity_hr_boost.get(activity, 0) + random.gauss(0, 5)
            hr = round(max(45, min(200, hr)), 0)

            # SpO2 (oxygen saturation)
            spo2 = round(max(85, min(100, 97 + random.gauss(0, 0.8) - (0 if activity != "exercising" else 1.5))), 1)

            # Blood pressure (correlated with HR)
            systolic = round(max(90, min(180, 110 + (hr - 70) * 0.3 + random.gauss(0, 5))), 0)
            diastolic = round(max(55, min(110, 70 + (hr - 70) * 0.15 + random.gauss(0, 3))), 0)

            # Steps — accumulate when active
            if activity in ("walking", "running", "exercising"):
                new_steps = int(random.gauss(80 if activity == "running" else 40, 15))
                step_counters[uid] += max(0, new_steps)

            # Calories burned (correlated with HR and activity)
            cal_rate = (hr - 50) * 0.05 * (1.2 if user["gender"] == "M" else 1.0)
            calorie_counters[uid] += max(0, cal_rate + random.gauss(0, 0.3))

            # Body temperature
            body_temp = round(36.6 + random.gauss(0, 0.2) + (0.5 if activity in ("running", "exercising", "cycling") else 0), 1)

            # Stress level (inversely correlated with fitness, positively with HR)
            stress = round(max(0, min(100, (hr - 60) * 0.5 + (1 - fit) * 30 + random.gauss(0, 8))), 1)

            # Sleep quality (only relevant during sleep)
            sleep_quality = round(max(0, min(100, 75 * fit + random.gauss(0, 10))), 0) if activity == "sleeping" else None

            record = {
                "user_id":          uid,
                "user_name":        user["name"],
                "age":              user["age"],
                "gender":           user["gender"],
                "fitness_level":    fit,
                "activity":         activity,
                "heart_rate_bpm":   int(hr),
                "spo2_pct":         spo2,
                "bp_systolic":      int(systolic),
                "bp_diastolic":     int(diastolic),
                "body_temp_c":      body_temp,
                "steps_total":      step_counters[uid],
                "calories_burned":  round(calorie_counters[uid], 1),
                "stress_level":     stress,
                "sleep_quality":    sleep_quality,
                "hydration_ml":     int(max(0, random.gauss(200, 80))) if activity != "sleeping" else 0,
                "tick":             tick,
            }

            # Anomaly: cardiac event, sensor glitch
            if random.random() < 0.02:
                anom = random.choice(["tachycardia", "bradycardia", "spo2_drop"])
                if anom == "tachycardia":
                    record["heart_rate_bpm"] = int(random.uniform(160, 210))
                elif anom == "bradycardia":
                    record["heart_rate_bpm"] = int(random.uniform(30, 45))
                else:
                    record["spo2_pct"] = round(random.uniform(80, 88), 1)
                record["_anomaly_injected"] = anom

            if random.random() < 0.01:
                record[random.choice(["spo2_pct", "body_temp_c", "stress_level"])] = None

            record["_timestamp"] = time.time()
            record["_record_id"] = tick * len(USERS) + USERS.index(user)
            yield record

        await asyncio.sleep(interval)


# ─── Registry ─────────────────────────────────────────────────────────
GENERATORS = {
    "market":    generate_market,
    "sensors":   generate_sensors,
    "ecommerce": generate_ecommerce,
    "ipl":       generate_ipl,
    "weather":   generate_weather,
    "social":    generate_social,
    "network":   generate_network,
    "health":    generate_health,
}

def get_generator(mode: str, interval: float = 1.0) -> AsyncGenerator[Dict[str, Any], None]:
    """Get a generator by mode name."""
    gen_fn = GENERATORS.get(mode, generate_market)
    return gen_fn(interval=interval)
