import base64
import io
import ipaddress
import os
import re
import socket
from datetime import datetime, timezone
from typing import Any, List, Sequence, Tuple

MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def month_to_sort_order(month_label: str) -> int:
    try:
        mon_str, yr_str = month_label.strip().split("-")
        mon_idx = MONTH_NAMES.index(mon_str[:3].title()) + 1
        yr = int(yr_str)
        full_yr = 2000 + yr if yr < 100 else yr
        return full_yr * 100 + mon_idx
    except Exception:
        return 999999


def next_month_label(month_label: str) -> str:
    mon_str, yr_str = month_label.strip().split("-")
    mon_idx = MONTH_NAMES.index(mon_str[:3].title())
    yr = int(yr_str)
    if mon_idx == 11:
        return f"Jan-{(yr + 1) % 100:02d}"
    return f"{MONTH_NAMES[mon_idx + 1]}-{yr:02d}"


def now_utc_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return cleaned or "item"


def parse_currency(value: str) -> float:
    if not value:
        return 0.0
    cleaned = re.sub(r"[₹,\s]", "", str(value))
    if not cleaned:
        return 0.0
    try:
        return round(float(cleaned), 2)
    except ValueError:
        return 0.0


def parse_int_or_none(value: str):
    if value is None:
        return None
    cleaned = str(value).strip()
    if not cleaned:
        return None
    try:
        return int(float(cleaned))
    except ValueError:
        return None


_LOCAL_HOST_RE = re.compile(r"^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.local)?$")
_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value: Any) -> Any:
    """Neutralize spreadsheet formula injection in exported CSV text cells."""
    if value is None:
        return ""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value
    text = str(value)
    if text.startswith(_CSV_FORMULA_PREFIXES) or text.lstrip(" ").startswith(_CSV_FORMULA_PREFIXES):
        return f"'{text}"
    return text


def sanitize_csv_row(row: Sequence[Any]) -> List[Any]:
    return [sanitize_csv_cell(cell) for cell in row]


def validate_lan_host(raw: str | None) -> str:
    """
    Validate a LAN IP or local hostname override.
    Allows empty string (clears override), private/loopback/link-local/CGNAT IPs,
    localhost, or single-label/.local LAN hostnames. Rejects URLs, public IPs, and unsafe chars.
    """
    if raw is None:
        return ""
    cleaned = raw.strip()
    if not cleaned:
        return ""
    if len(cleaned) > 253 or any(ch in cleaned for ch in ("/", "\\", "?", "#", "@", " ", "\t", "\r", "\n")):
        raise ValueError("Invalid LAN host override")

    try:
        ip = ipaddress.ip_address(cleaned)
    except ValueError:
        if _LOCAL_HOST_RE.fullmatch(cleaned):
            return cleaned
        raise ValueError("LAN override must be a private IPv4/IPv6 address or .local hostname")

    if ip.is_unspecified or ip.is_multicast or ip.is_global:
        raise ValueError("LAN override must be a private or loopback IP address")
    return str(ip)


def discover_lan_ip(override_host: str | None = None) -> Tuple[str, bool]:
    """
    Returns (ip_or_host, is_docker_bridge_guess).
    Priority:
      1. Explicit override_host from request (if valid and not localhost/127.0.0.1)
      2. HOST_LAN_IP environment variable
      3. Outbound UDP socket trick + hostname resolution preferring 192.168.* / 10.*
    """
    if override_host:
        validated_override = validate_lan_host(override_host)
        if validated_override and validated_override not in ("localhost", "127.0.0.1", "::1"):
            return validated_override, False

    env_ip = os.environ.get("HOST_LAN_IP", "").strip()
    if env_ip:
        try:
            validated_env = validate_lan_host(env_ip)
            if validated_env:
                return validated_env, False
        except ValueError:
            pass

    candidates: list[str] = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.3)
        s.connect(("8.8.8.8", 80))
        candidates.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip not in candidates and not ip.startswith("127."):
                candidates.append(ip)
    except OSError:
        pass

    for ip in candidates:
        if ip.startswith("192.168.") and not ip.startswith("192.168.65."):
            return ip, False
    for ip in candidates:
        if ip.startswith("10."):
            return ip, False

    if candidates:
        first = candidates[0]
        is_bridge = first.startswith("172.") or first.startswith("192.168.65.")
        return first, is_bridge

    return "127.0.0.1", False


def generate_qr_data_url(text: str) -> str:
    import qrcode

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(text)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#10B981", back_color="#0D0D0F")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"
