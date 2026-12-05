import json
import math
import os
import re
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from .database import db_session
from .models import StrategyQuoteRequestItem
from .utils import now_utc_iso

_VALID_TICKER_RE = re.compile(r"^[A-Z0-9][A-Z0-9.\-&]{0,20}$")


def get_cache_ttl_seconds() -> int:
    raw = os.environ.get("CMP_CACHE_TTL_SECONDS", "300").strip()
    if not raw:
        return 300
    try:
        return max(0, int(raw))
    except ValueError:
        return 300


def _to_positive_float(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    try:
        cleaned = str(val).replace(",", "").strip()
        num = float(cleaned)
        if math.isfinite(num) and num > 0:
            return round(num, 4)
    except (TypeError, ValueError):
        pass
    return None


def _clean_sector(val: Any) -> Optional[str]:
    if not isinstance(val, str):
        return None
    cleaned = val.strip()
    if not cleaned:
        return None
    return cleaned[:80]


def _extract_yfinance_sector(ticker_obj: Any) -> Optional[str]:
    try:
        info = getattr(ticker_obj, "info", None)
        if isinstance(info, dict):
            return _clean_sector(info.get("sector")) or _clean_sector(info.get("industry"))
    except Exception:
        pass
    return None


def _fetch_yfinance_quote(yf_symbol: str, include_sector: bool = False) -> Tuple[Optional[float], Optional[str]]:
    try:
        import yfinance as yf  # type: ignore
    except ImportError:
        return None, None

    try:
        ticker_obj = yf.Ticker(yf_symbol)
        price: Optional[float] = None
        fast_info = getattr(ticker_obj, "fast_info", None)
        if fast_info is not None:
            for key in ("lastPrice", "last_price", "regularMarketPrice", "previousClose", "previous_close"):
                candidate = None
                try:
                    candidate = fast_info.get(key) if hasattr(fast_info, "get") else getattr(fast_info, key, None)
                except Exception:
                    candidate = None
                price = _to_positive_float(candidate)
                if price is not None:
                    break

        if price is None:
            hist = ticker_obj.history(period="5d")
            if hist is not None and not hist.empty and "Close" in hist:
                closes = hist["Close"].dropna()
                if not closes.empty:
                    price = _to_positive_float(closes.iloc[-1])

        if price is None:
            return None, None

        sector = _extract_yfinance_sector(ticker_obj) if include_sector else None
        return price, sector
    except Exception:
        return None, None


def _fetch_yfinance_price(yf_symbol: str) -> Optional[float]:
    price, _ = _fetch_yfinance_quote(yf_symbol, include_sector=False)
    return price


def _http_get_json(url: str, headers: Optional[Dict[str, str]] = None, timeout: float = 5.0) -> Optional[Dict[str, Any]]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "FinTrack/2.0",
            "Accept": "application/json",
            **(headers or {}),
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read(256_000).decode("utf-8", errors="ignore")
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def _extract_indianapi_sector(data: Dict[str, Any]) -> Optional[str]:
    sector = _clean_sector(data.get("sector")) or _clean_sector(data.get("industry"))
    if sector:
        return sector
    profile = data.get("companyProfile")
    if isinstance(profile, dict):
        return (
            _clean_sector(profile.get("sector"))
            or _clean_sector(profile.get("mgIndustry"))
            or _clean_sector(profile.get("industry"))
        )
    return None


def _fetch_indianapi_quote(base_ticker: str, exchange_hint: Optional[str] = None) -> Tuple[Optional[float], Optional[str]]:
    api_key = os.environ.get("INDIANAPI_KEY", "").strip()
    if not api_key:
        return None, None
    encoded = urllib.parse.quote(base_ticker, safe="")
    url = f"https://stock.indianapi.in/stock?name={encoded}"
    data = _http_get_json(url, headers={"X-Api-Key": api_key})
    if not data:
        return None, None

    sector = _extract_indianapi_sector(data)
    curr = data.get("currentPrice")
    if isinstance(curr, dict):
        prefer_bse = (exchange_hint or "").upper() in ("BO", "BSE")
        keys = ("BSE", "NSE") if prefer_bse else ("NSE", "BSE")
        for ex in keys:
            price = _to_positive_float(curr.get(ex))
            if price is not None:
                return price, sector
    else:
        price = _to_positive_float(curr)
        if price is not None:
            return price, sector

    for fallback_key in ("price", "lastPrice", "ltp"):
        price = _to_positive_float(data.get(fallback_key))
        if price is not None:
            return price, sector
    return None, None


def _fetch_twelvedata_quote(symbol: str, include_sector: bool = False) -> Tuple[Optional[float], Optional[str]]:
    api_key = os.environ.get("TWELVEDATA_API_KEY", "").strip()
    if not api_key:
        return None, None
    encoded_sym = urllib.parse.quote(symbol, safe="/")
    encoded_key = urllib.parse.quote(api_key, safe="")

    price_data = _http_get_json(f"https://api.twelvedata.com/price?symbol={encoded_sym}&apikey={encoded_key}")
    if price_data and "price" in price_data:
        price = _to_positive_float(price_data.get("price"))
        if price is not None:
            sector = _clean_sector(price_data.get("sector")) if include_sector else None
            return price, sector

    quote_data = _http_get_json(f"https://api.twelvedata.com/quote?symbol={encoded_sym}&apikey={encoded_key}")
    if quote_data:
        sector = (
            _clean_sector(quote_data.get("sector")) or _clean_sector(quote_data.get("industry"))
            if include_sector
            else None
        )
        for key in ("close", "price", "previous_close"):
            price = _to_positive_float(quote_data.get(key))
            if price is not None:
                return price, sector
    return None, None


def _fetch_twelvedata_price(symbol: str) -> Optional[float]:
    price, _ = _fetch_twelvedata_quote(symbol, include_sector=False)
    return price


def _read_cached_quote(conn, cache_key: str, ttl_seconds: int, force: bool) -> Optional[Dict[str, Any]]:
    if force or ttl_seconds <= 0:
        return None
    row = conn.execute("SELECT * FROM strategy_quote_cache WHERE cache_key = ?", (cache_key,)).fetchone()
    if not row:
        return None
    age = time.time() - float(row["fetched_ts"])
    if age < ttl_seconds:
        sector_val = _clean_sector(row["sector"]) if "sector" in row.keys() else None
        return {
            "symbol": row["symbol"],
            "market": row["market"],
            "currency": row["currency"],
            "price": row["price"],
            "sector": sector_val,
            "source": row["source"],
            "fetched_at": row["fetched_at"],
            "cached": True,
        }
    return None


def _write_cached_quote(
    conn,
    cache_key: str,
    symbol: str,
    market: str,
    currency: str,
    price: float,
    source: str,
    fetched_at: str,
    sector: Optional[str] = None,
) -> None:
    conn.execute(
        """
        INSERT INTO strategy_quote_cache (cache_key, symbol, market, currency, price, sector, source, fetched_at, fetched_ts)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
            symbol = excluded.symbol,
            market = excluded.market,
            currency = excluded.currency,
            price = excluded.price,
            sector = excluded.sector,
            source = excluded.source,
            fetched_at = excluded.fetched_at,
            fetched_ts = excluded.fetched_ts
        """,
        (cache_key, symbol, market, currency, price, sector or "", source, fetched_at, time.time()),
    )


def _resolve_indian_quote(base_ticker: str, exchange_hint: Optional[str]) -> Tuple[Optional[float], Optional[str], Optional[str]]:
    prefer_bse = (exchange_hint or "").upper() in ("BO", "BSE")
    suffixes = (".BO", ".NS") if prefer_bse else (".NS", ".BO")
    for suffix in suffixes:
        price, sector = _fetch_yfinance_quote(f"{base_ticker}{suffix}", include_sector=True)
        if price is not None:
            return price, sector, "yfinance"

    fallback_price, fallback_sector = _fetch_indianapi_quote(base_ticker, exchange_hint)
    if fallback_price is not None:
        return fallback_price, fallback_sector, "indianapi"
    return None, None, None


def _resolve_us_quote(ticker: str) -> Tuple[Optional[float], Optional[str], Optional[str]]:
    price, sector = _fetch_yfinance_quote(ticker, include_sector=True)
    if price is not None:
        return price, sector, "yfinance"

    fallback_price, fallback_sector = _fetch_twelvedata_quote(ticker, include_sector=True)
    if fallback_price is not None:
        return fallback_price, fallback_sector, "twelvedata"
    return None, None, None


def _resolve_usd_inr(conn, ttl_seconds: int, force: bool) -> Dict[str, Any]:
    cache_key = "FX:USDINR"
    cached = _read_cached_quote(conn, cache_key, ttl_seconds, force)
    if cached:
        return cached

    fetched_at = now_utc_iso()
    price = _fetch_yfinance_price("USDINR=X")
    source: Optional[str] = "yfinance" if price is not None else None
    if price is None:
        price = _fetch_twelvedata_price("USD/INR")
        if price is not None:
            source = "twelvedata"

    if price is not None and source is not None:
        _write_cached_quote(conn, cache_key, "USD/INR", "FX", "INR", price, source, fetched_at)
        return {
            "symbol": "USD/INR",
            "market": "FX",
            "currency": "INR",
            "price": price,
            "source": source,
            "fetched_at": fetched_at,
            "cached": False,
        }

    return {
        "symbol": "USD/INR",
        "market": "FX",
        "currency": "INR",
        "price": None,
        "source": None,
        "fetched_at": fetched_at,
        "cached": False,
        "error": "Could not resolve USD/INR FX rate",
    }


def resolve_strategy_quotes(items: List[StrategyQuoteRequestItem], force: bool = False) -> Dict[str, Any]:
    ttl_seconds = get_cache_ttl_seconds()
    quotes: List[Dict[str, Any]] = []
    seen_keys = set()
    needs_usd_inr = False

    with db_session() as conn:
        for item in items:
            raw_ticker = (item.ticker or "").strip().upper()
            market = "US" if (item.market or "").strip().upper() == "US" else "IN"
            currency = "USD" if market == "US" else "INR"
            base_ticker = re.sub(r"\.(NS|BO)$", "", raw_ticker) if market == "IN" else raw_ticker

            if not base_ticker or not _VALID_TICKER_RE.match(base_ticker):
                quotes.append({
                    "symbol": raw_ticker or "",
                    "market": market,
                    "currency": currency,
                    "price": None,
                    "sector": None,
                    "source": None,
                    "fetched_at": now_utc_iso(),
                    "cached": False,
                    "error": "Invalid ticker symbol",
                })
                continue

            if market == "US":
                needs_usd_inr = True

            cache_key = f"{market}:{base_ticker}"
            if cache_key in seen_keys:
                continue
            seen_keys.add(cache_key)

            cached = _read_cached_quote(conn, cache_key, ttl_seconds, force)
            if cached:
                quotes.append(cached)
                continue

            fetched_at = now_utc_iso()
            if market == "IN":
                price, sector, source = _resolve_indian_quote(base_ticker, item.exchange_hint)
            else:
                price, sector, source = _resolve_us_quote(base_ticker)

            if price is not None and source is not None:
                _write_cached_quote(conn, cache_key, base_ticker, market, currency, price, source, fetched_at, sector=sector)
                quotes.append({
                    "symbol": base_ticker,
                    "market": market,
                    "currency": currency,
                    "price": price,
                    "sector": sector,
                    "source": source,
                    "fetched_at": fetched_at,
                    "cached": False,
                })
            else:
                quotes.append({
                    "symbol": base_ticker,
                    "market": market,
                    "currency": currency,
                    "price": None,
                    "sector": None,
                    "source": None,
                    "fetched_at": fetched_at,
                    "cached": False,
                    "error": f"No live price resolved for {base_ticker} ({market})",
                })

        usd_inr = _resolve_usd_inr(conn, ttl_seconds, force) if needs_usd_inr else None

    return {
        "quotes": quotes,
        "usd_inr": usd_inr,
        "cache_ttl_seconds": ttl_seconds,
        "server_time": now_utc_iso(),
    }
