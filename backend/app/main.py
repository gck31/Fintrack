import csv
import io
import json
import os
import re
import secrets
import urllib.error
import urllib.request
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response

from .card_intel import CARD_OFFICIAL_URLS, get_default_card_intel
from .database import db_session, init_db
from .models import (
    AiChatRequest,
    CardPaymentLogItem,
    CreditCardItem,
    DailyLedgerEntryItem,
    DailyLedgerItem,
    DailyLedgerPinItem,
    ExpenseItem,
    GoalItem,
    GoalProfileItem,
    InvestmentStrategyItem,
    LanIpSettingRequest,
    LoanProfileItem,
    MonthMetaItem,
    MonthlyRecordItem,
    NoteVoucherItem,
    PaymentModeItem,
    StrategyHoldingCmpItem,
    StrategyQuoteRequest,
    StrategyTradeItem,
    SubscriptionItem,
    SyncChanges,
    SyncPayload,
    SyncResponse,
    SyncStats,
    TagColorItem,
    ThemeSettingRequest,
    WalletHistoryLogItem,
)
from .quotes import resolve_strategy_quotes
from .seed import INITIAL_SEED_MONTHS, seed_database
from .utils import (
    discover_lan_ip,
    generate_qr_data_url,
    now_utc_iso,
    sanitize_csv_row,
    validate_lan_host,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    seed_database(force=False)
    yield


app = FastAPI(title="FinTrack Local-First API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def rows_to_dicts(rows) -> List[Dict[str, Any]]:
    return [dict(r) for r in rows]


def get_dynamic_months(conn) -> List[str]:
    rows = conn.execute(
        "SELECT month FROM months_meta WHERE is_deleted = 0 ORDER BY sort_order ASC"
    ).fetchall()
    return [r["month"] for r in rows] if rows else list(INITIAL_SEED_MONTHS)


def build_summary(conn) -> dict:
    expenses = rows_to_dicts(
        conn.execute("SELECT * FROM expenses WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
    )
    cards = rows_to_dicts(
        conn.execute("SELECT * FROM credit_cards WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
    )
    dynamic_months = get_dynamic_months(conn)

    core_active = round(sum(e["amount"] for e in expenses if e["active"] == 1), 2)
    periodic_investment = round(sum(e["amount"] for e in expenses if e["active"] == 2), 2)
    paused = round(sum(e["amount"] for e in expenses if e["active"] == 0), 2)
    grand_total = round(core_active + periodic_investment + paused, 2)

    cat_map: Dict[str, Dict[str, Any]] = {}
    for e in expenses:
        cat = e["category"] or "Other"
        if cat not in cat_map:
            cat_map[cat] = {"category": cat, "total": 0.0, "core": 0.0, "periodic": 0.0, "paused": 0.0, "count": 0}
        cat_map[cat]["total"] = round(cat_map[cat]["total"] + e["amount"], 2)
        if e["active"] == 1:
            cat_map[cat]["core"] = round(cat_map[cat]["core"] + e["amount"], 2)
        elif e["active"] == 2:
            cat_map[cat]["periodic"] = round(cat_map[cat]["periodic"] + e["amount"], 2)
        else:
            cat_map[cat]["paused"] = round(cat_map[cat]["paused"] + e["amount"], 2)
        cat_map[cat]["count"] += 1

    total_limit = round(sum(c["card_limit"] for c in cards), 2)
    total_due = round(sum(c["amount_due"] for c in cards), 2)

    return {
        "core_active": core_active,
        "periodic_investment": periodic_investment,
        "paused": paused,
        "grand_total": grand_total,
        "categories": sorted(cat_map.values(), key=lambda x: x["total"], reverse=True),
        "cards_total_limit": total_limit,
        "cards_total_due": total_due,
        "months": dynamic_months,
    }


def require_sync_token(
    x_fintrack_sync_key: Optional[str] = Header(default=None, alias="X-FinTrack-Sync-Key"),
) -> None:
    expected = os.environ.get("FINTRACK_SYNC_TOKEN", "").strip()
    if not expected:
        return
    provided = (x_fintrack_sync_key or "").strip()
    if not secrets.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Invalid or missing X-FinTrack-Sync-Key")


def get_configured_port(env_name: str, default: int) -> int:
    """Parse a TCP port from environment variables, falling back safely if unset or invalid."""
    raw = os.environ.get(env_name, "").strip()
    if not raw:
        return default
    try:
        parsed = int(raw)
        return parsed if 1 <= parsed <= 65535 else default
    except ValueError:
        return default


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "server_time": now_utc_iso(),
        "frontend_port": get_configured_port("FRONTEND_PORT", 3000),
        "backend_port": get_configured_port("BACKEND_PORT", 8000),
    }


@app.get("/api/bootstrap", dependencies=[Depends(require_sync_token)])
def bootstrap():
    with db_session() as conn:
        expenses = rows_to_dicts(
            conn.execute("SELECT * FROM expenses WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        monthly_records = rows_to_dicts(
            conn.execute("SELECT * FROM monthly_records WHERE is_deleted = 0").fetchall()
        )
        credit_cards = rows_to_dicts(
            conn.execute("SELECT * FROM credit_cards WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        payment_modes = rows_to_dicts(
            conn.execute("SELECT * FROM payment_modes WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        notes_and_vouchers = rows_to_dicts(
            conn.execute("SELECT * FROM notes_and_vouchers WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        months_meta = rows_to_dicts(
            conn.execute("SELECT * FROM months_meta WHERE is_deleted = 0 ORDER BY sort_order ASC").fetchall()
        )
        card_payment_logs = rows_to_dicts(
            conn.execute("SELECT * FROM card_payment_logs WHERE is_deleted = 0 ORDER BY paid_at DESC").fetchall()
        )
        tag_colors = rows_to_dicts(
            conn.execute("SELECT * FROM tag_colors WHERE is_deleted = 0 ORDER BY tag_type ASC, tag_name ASC").fetchall()
        )
        loan_profiles = rows_to_dicts(
            conn.execute("SELECT * FROM loan_profiles WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        goal_profiles = rows_to_dicts(
            conn.execute("SELECT * FROM goal_profiles WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        goals = rows_to_dicts(
            conn.execute("SELECT * FROM goals WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        wallet_history_logs = rows_to_dicts(
            conn.execute("SELECT * FROM wallet_history_logs WHERE is_deleted = 0 ORDER BY changed_at DESC").fetchall()
        )
        daily_ledgers = rows_to_dicts(
            conn.execute("SELECT * FROM daily_ledgers WHERE is_deleted = 0 ORDER BY year DESC, month_num DESC").fetchall()
        )
        daily_ledger_pins = rows_to_dicts(
            conn.execute("SELECT * FROM daily_ledger_pins WHERE is_deleted = 0 ORDER BY sort_order ASC").fetchall()
        )
        daily_ledger_entries = rows_to_dicts(
            conn.execute(
                "SELECT * FROM daily_ledger_entries WHERE is_deleted = 0 ORDER BY date_str ASC, entry_order ASC"
            ).fetchall()
        )
        investment_strategies = rows_to_dicts(
            conn.execute("SELECT * FROM investment_strategies WHERE is_deleted = 0 ORDER BY sort_order ASC").fetchall()
        )
        strategy_trades = rows_to_dicts(
            conn.execute("SELECT * FROM strategy_trades WHERE is_deleted = 0 ORDER BY trade_date ASC, updated_at ASC").fetchall()
        )
        strategy_holdings_cmp = rows_to_dicts(
            conn.execute("SELECT * FROM strategy_holdings_cmp WHERE is_deleted = 0 ORDER BY ticker ASC").fetchall()
        )
        subscriptions = rows_to_dicts(
            conn.execute("SELECT * FROM subscriptions WHERE is_deleted = 0 ORDER BY name ASC").fetchall()
        )
        summary = build_summary(conn)

    return {
        "server_time": now_utc_iso(),
        "expenses": expenses,
        "monthly_records": monthly_records,
        "credit_cards": credit_cards,
        "payment_modes": payment_modes,
        "notes_and_vouchers": notes_and_vouchers,
        "months_meta": months_meta,
        "card_payment_logs": card_payment_logs,
        "tag_colors": tag_colors,
        "loan_profiles": loan_profiles,
        "goal_profiles": goal_profiles,
        "goals": goals,
        "wallet_history_logs": wallet_history_logs,
        "daily_ledgers": daily_ledgers,
        "daily_ledger_pins": daily_ledger_pins,
        "daily_ledger_entries": daily_ledger_entries,
        "investment_strategies": investment_strategies,
        "strategy_trades": strategy_trades,
        "strategy_holdings_cmp": strategy_holdings_cmp,
        "subscriptions": subscriptions,
        "summary": summary,
    }


def get_persisted_lan_ip(conn) -> str:
    row = conn.execute("SELECT value FROM app_settings WHERE key = 'lan_ip_override'").fetchone()
    if not row or not row["value"]:
        return ""
    try:
        return validate_lan_host(row["value"])
    except ValueError:
        return ""


def build_qr_payload(host: Optional[str], port: Optional[int], persisted_override: str) -> dict:
    validated_host = ""
    if host:
        try:
            validated_host = validate_lan_host(host)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    effective_host = (
        validated_host
        if (validated_host and validated_host not in ("localhost", "127.0.0.1", "::1"))
        else (persisted_override or None)
    )
    lan_ip, is_bridge = discover_lan_ip(effective_host)
    frontend_port = port or get_configured_port("FRONTEND_PORT", 3000)
    backend_port = get_configured_port("BACKEND_PORT", 8000)
    pair_url = f"http://{lan_ip}:{frontend_port}"
    api_url = f"http://{lan_ip}:{backend_port}"
    qr_data_url = generate_qr_data_url(pair_url)
    return {
        "lan_ip": lan_ip,
        "frontend_port": frontend_port,
        "backend_port": backend_port,
        "pair_url": pair_url,
        "api_url": api_url,
        "qr_data_url": qr_data_url,
        "is_docker_bridge_guess": is_bridge,
        "persisted_override": persisted_override,
    }


@app.get("/api/sync/qr")
def sync_qr(
    host: Optional[str] = Query(default=None, description="Optional host IP/domain override"),
    port: Optional[int] = Query(default=None, ge=1, le=65535, description="Frontend port override"),
):
    with db_session() as conn:
        persisted_override = get_persisted_lan_ip(conn)
    return build_qr_payload(host, port, persisted_override)


@app.get("/api/settings/lan-ip")
def get_lan_ip_setting():
    with db_session() as conn:
        return {"lan_ip_override": get_persisted_lan_ip(conn)}


@app.put("/api/settings/lan-ip")
def set_lan_ip_setting(body: LanIpSettingRequest):
    try:
        cleaned = validate_lan_host(body.lan_ip)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    ts = now_utc_iso()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('lan_ip_override', ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (cleaned, ts),
        )
    return {
        "lan_ip_override": cleaned,
        "qr": build_qr_payload(cleaned or None, None, cleaned),
    }


@app.get("/api/settings/theme")
def get_theme_setting():
    with db_session() as conn:
        row = conn.execute("SELECT value FROM app_settings WHERE key = 'ui_theme'").fetchone()
        theme = row["value"] if row and row["value"] in ("dark", "light") else "dark"
    return {"theme": theme}


@app.put("/api/settings/theme")
def set_theme_setting(body: ThemeSettingRequest):
    cleaned = body.theme.strip().lower()
    if cleaned not in ("dark", "light"):
        raise HTTPException(status_code=400, detail="Theme must be 'dark' or 'light'")
    ts = now_utc_iso()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('ui_theme', ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (cleaned, ts),
        )
    return {"theme": cleaned}


TABLE_CONFIG = {
    "expenses": {
        "cols": ["id", "row_order", "expense", "category", "amount", "mode", "charges", "active", "remarks", "renewal_note", "ended_from_month", "updated_at", "is_deleted"],
        "model": ExpenseItem,
        "order_by": "row_order ASC",
    },
    "monthly_records": {
        "cols": ["id", "expense_id", "month", "is_paid", "status", "amount", "is_archived", "updated_at", "is_deleted"],
        "model": MonthlyRecordItem,
        "order_by": "id ASC",
    },
    "credit_cards": {
        "cols": [
            "id", "row_order", "card", "type", "network", "card_limit", "status",
            "statement_gen", "bill_due", "amount_due", "payment_status", "payment_date",
            "card_visual_theme", "image_url", "annual_fee", "fee_waiver_rule",
            "reward_rate_summary", "key_perks", "fine_print_decoded", "last_fetched_at",
            "updated_at", "is_deleted",
        ],
        "model": CreditCardItem,
        "order_by": "row_order ASC",
    },
    "payment_modes": {
        "cols": ["id", "row_order", "name", "type", "monthly_limit", "amount_used", "remaining_balance", "tx_count", "notes", "updated_at", "is_deleted"],
        "model": PaymentModeItem,
        "order_by": "row_order ASC",
    },
    "notes_and_vouchers": {
        "cols": ["id", "row_order", "kind", "title", "content", "total_amount", "used_amount", "remaining_amount", "updated_at", "is_deleted"],
        "model": NoteVoucherItem,
        "order_by": "row_order ASC",
    },
    "months_meta": {
        "cols": ["id", "month", "sort_order", "status", "settled_at", "rollover_summary", "updated_at", "is_deleted"],
        "model": MonthMetaItem,
        "order_by": "sort_order ASC",
    },
    "card_payment_logs": {
        "cols": ["id", "card_id", "card_name", "amount_paid", "billing_month", "paid_at", "updated_at", "is_deleted"],
        "model": CardPaymentLogItem,
        "order_by": "paid_at DESC",
    },
    "tag_colors": {
        "cols": ["id", "tag_name", "tag_type", "color_hex", "updated_at", "is_deleted"],
        "model": TagColorItem,
        "order_by": "tag_type ASC, tag_name ASC",
    },
    "loan_profiles": {
        "cols": [
            "id", "row_order", "name", "principal", "annual_rate", "tenure_months",
            "schedule_view", "parked_pool_amount", "expected_park_return_pct",
            "custom_prepayments", "updated_at", "is_deleted",
        ],
        "model": LoanProfileItem,
        "order_by": "row_order ASC",
    },
    "goal_profiles": {
        "cols": ["id", "row_order", "name", "updated_at", "is_deleted"],
        "model": GoalProfileItem,
        "order_by": "row_order ASC",
    },
    "goals": {
        "cols": [
            "id", "profile_id", "row_order", "title", "target_amount", "current_value",
            "target_years", "is_actively_investing", "monthly_sip", "value_logs",
            "updated_at", "is_deleted",
        ],
        "model": GoalItem,
        "order_by": "row_order ASC",
    },
    "wallet_history_logs": {
        "cols": [
            "id", "voucher_id", "wallet_name", "previous_balance", "new_balance",
            "delta", "month_label", "note", "changed_at", "updated_at", "is_deleted",
        ],
        "model": WalletHistoryLogItem,
        "order_by": "changed_at DESC",
    },
    "daily_ledgers": {
        "cols": ["id", "month_label", "year", "month_num", "created_at", "updated_at", "is_deleted"],
        "model": DailyLedgerItem,
        "order_by": "year DESC, month_num DESC",
    },
    "daily_ledger_pins": {
        "cols": [
            "id", "month_label", "category_key", "category_label", "icon_key", "color_hex",
            "sort_order", "is_pinned", "updated_at", "is_deleted",
        ],
        "model": DailyLedgerPinItem,
        "order_by": "sort_order ASC",
    },
    "daily_ledger_entries": {
        "cols": [
            "id", "month_label", "date_str", "day_num", "category_key", "category_label",
            "icon_key", "color_hex", "amount", "note", "entry_order", "updated_at", "is_deleted",
        ],
        "model": DailyLedgerEntryItem,
        "order_by": "date_str ASC, entry_order ASC",
    },
    "investment_strategies": {
        "cols": [
            "id", "name", "source_group", "broker", "market", "currency", "strategy_type",
            "target_budget", "per_stock_allocation", "review_end_date", "status",
            "sort_order", "created_at", "updated_at", "is_deleted",
        ],
        "model": InvestmentStrategyItem,
        "order_by": "sort_order ASC",
    },
    "strategy_trades": {
        "cols": [
            "id", "strategy_id", "ticker", "stock_name", "action", "quantity", "price",
            "fx_rate_inr", "trade_date", "note", "updated_at", "is_deleted",
        ],
        "model": StrategyTradeItem,
        "order_by": "trade_date ASC, updated_at ASC",
    },
    "strategy_holdings_cmp": {
        "cols": [
            "id", "strategy_id", "ticker", "market", "currency", "cmp", "sector",
            "price_source", "price_updated_at", "updated_at", "is_deleted",
        ],
        "model": StrategyHoldingCmpItem,
        "order_by": "ticker ASC",
    },
    "subscriptions": {
        "cols": [
            "id", "name", "category", "amount", "currency", "billing_cycle",
            "custom_interval_months", "next_billing_date", "auto_renew",
            "payment_source", "status", "notes", "created_at", "updated_at", "is_deleted",
        ],
        "model": SubscriptionItem,
        "order_by": "name ASC",
    },
}


def merge_table(
    conn,
    table_name: str,
    incoming_items: list,
    last_synced_at: Optional[str],
    full_sync: bool,
    stats: SyncStats,
    override_server: bool = False,
) -> list:
    if table_name not in TABLE_CONFIG:
        raise ValueError(f"Unsupported table: {table_name}")
    cfg = TABLE_CONFIG[table_name]
    cols = cfg["cols"]
    placeholders = ", ".join(["?"] * len(cols))
    col_list = ", ".join(cols)
    update_assigns = ", ".join([f"{c} = ?" for c in cols[1:]])

    conflict_server_ids = set()
    incoming_ids = set()
    ts = now_utc_iso()

    for item in incoming_items:
        data = item.model_dump()
        row_id = data["id"]
        incoming_ids.add(row_id)
        stats.pushed_total += 1
        existing = conn.execute(f"SELECT updated_at FROM {table_name} WHERE id = ?", (row_id,)).fetchone()
        if existing is None:
            values = [data[c] for c in cols]
            conn.execute(f"INSERT INTO {table_name} ({col_list}) VALUES ({placeholders})", values)
            stats.inserted += 1
        elif override_server or data["updated_at"] > existing["updated_at"]:
            if override_server and data["updated_at"] <= existing["updated_at"]:
                data["updated_at"] = ts
            values = [data[c] for c in cols[1:]] + [row_id]
            conn.execute(f"UPDATE {table_name} SET {update_assigns} WHERE id = ?", values)
            stats.updated_from_client += 1
        else:
            stats.kept_server += 1
            if data["updated_at"] < existing["updated_at"]:
                conflict_server_ids.add(row_id)

    if override_server and full_sync:
        active_rows = conn.execute(f"SELECT id FROM {table_name} WHERE is_deleted = 0").fetchall()
        absent_ids = [r["id"] for r in active_rows if r["id"] not in incoming_ids]
        if absent_ids:
            conn.executemany(
                f"UPDATE {table_name} SET is_deleted = 1, updated_at = ? WHERE id = ?",
                [(ts, rid) for rid in absent_ids],
            )

    if full_sync or not last_synced_at:
        server_rows = rows_to_dicts(
            conn.execute(f"SELECT {col_list} FROM {table_name} ORDER BY {cfg['order_by']}").fetchall()
        )
    else:
        server_rows = rows_to_dicts(
            conn.execute(
                f"SELECT {col_list} FROM {table_name} WHERE updated_at > ? ORDER BY {cfg['order_by']}",
                (last_synced_at,),
            ).fetchall()
        )
        if conflict_server_ids:
            seen = {r["id"] for r in server_rows}
            for cid in conflict_server_ids:
                if cid not in seen:
                    extra = conn.execute(f"SELECT {col_list} FROM {table_name} WHERE id = ?", (cid,)).fetchone()
                    if extra:
                        server_rows.append(dict(extra))

    stats.pulled_total += len(server_rows)
    return [cfg["model"](**r) for r in server_rows]


@app.post("/api/sync", response_model=SyncResponse, dependencies=[Depends(require_sync_token)])
def sync_bidirectional(payload: SyncPayload):
    stats = SyncStats()
    override = bool(payload.override_server and payload.full_sync)
    with db_session() as conn:
        changes = SyncChanges(
            expenses=merge_table(conn, "expenses", payload.expenses, payload.last_synced_at, payload.full_sync, stats, override),
            monthly_records=merge_table(conn, "monthly_records", payload.monthly_records, payload.last_synced_at, payload.full_sync, stats, override),
            credit_cards=merge_table(conn, "credit_cards", payload.credit_cards, payload.last_synced_at, payload.full_sync, stats, override),
            payment_modes=merge_table(conn, "payment_modes", payload.payment_modes, payload.last_synced_at, payload.full_sync, stats, override),
            notes_and_vouchers=merge_table(conn, "notes_and_vouchers", payload.notes_and_vouchers, payload.last_synced_at, payload.full_sync, stats, override),
            months_meta=merge_table(conn, "months_meta", payload.months_meta, payload.last_synced_at, payload.full_sync, stats, override),
            card_payment_logs=merge_table(conn, "card_payment_logs", payload.card_payment_logs, payload.last_synced_at, payload.full_sync, stats, override),
            tag_colors=merge_table(conn, "tag_colors", payload.tag_colors, payload.last_synced_at, payload.full_sync, stats, override),
            loan_profiles=merge_table(conn, "loan_profiles", payload.loan_profiles, payload.last_synced_at, payload.full_sync, stats, override),
            goal_profiles=merge_table(conn, "goal_profiles", payload.goal_profiles, payload.last_synced_at, payload.full_sync, stats, override),
            goals=merge_table(conn, "goals", payload.goals, payload.last_synced_at, payload.full_sync, stats, override),
            wallet_history_logs=merge_table(conn, "wallet_history_logs", payload.wallet_history_logs, payload.last_synced_at, payload.full_sync, stats, override),
            daily_ledgers=merge_table(conn, "daily_ledgers", payload.daily_ledgers, payload.last_synced_at, payload.full_sync, stats, override),
            daily_ledger_pins=merge_table(conn, "daily_ledger_pins", payload.daily_ledger_pins, payload.last_synced_at, payload.full_sync, stats, override),
            daily_ledger_entries=merge_table(conn, "daily_ledger_entries", payload.daily_ledger_entries, payload.last_synced_at, payload.full_sync, stats, override),
            investment_strategies=merge_table(conn, "investment_strategies", payload.investment_strategies, payload.last_synced_at, payload.full_sync, stats, override),
            strategy_trades=merge_table(conn, "strategy_trades", payload.strategy_trades, payload.last_synced_at, payload.full_sync, stats, override),
            strategy_holdings_cmp=merge_table(conn, "strategy_holdings_cmp", payload.strategy_holdings_cmp, payload.last_synced_at, payload.full_sync, stats, override),
            subscriptions=merge_table(conn, "subscriptions", payload.subscriptions, payload.last_synced_at, payload.full_sync, stats, override),
        )
    return SyncResponse(server_time=now_utc_iso(), stats=stats, changes=changes)


@app.post("/api/strategy-ledger/quotes", dependencies=[Depends(require_sync_token)])
def fetch_strategy_ledger_quotes(body: StrategyQuoteRequest):
    return resolve_strategy_quotes(body.items, force=body.force)


@app.post("/api/ai/chat", dependencies=[Depends(require_sync_token)])
def ai_chat_proxy(body: AiChatRequest):
    """Forward FinTrack AI Advisor requests to OpenRouter when client delegates to laptop backend."""
    api_key = (body.api_key or "").strip() or os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="OpenRouter API key not configured. Add it in Settings -> AI Advisor or set OPENROUTER_API_KEY.",
        )

    model_slug = (body.model or "").strip() or "meta-llama/llama-3.3-70b-instruct:free"
    payload = {
        "model": model_slug,
        "messages": [{"role": m.role, "content": m.content} for m in body.messages],
        "temperature": body.temperature,
        "max_tokens": body.max_tokens,
    }
    req = urllib.request.Request(
        "https://openrouter.ai/api/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:3000",
            "X-Title": "FinTrack AI Advisor",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=120.0) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            data = json.loads(raw)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace") if exc.fp else ""
        detail = f"OpenRouter error ({exc.code})"
        if err_body:
            try:
                parsed_err = json.loads(err_body)
                msg = parsed_err.get("error", {}).get("message") or parsed_err.get("message")
                if msg:
                    detail = f"{detail}: {msg}"
            except ValueError:
                detail = f"{detail}: {err_body[:240]}"
        raise HTTPException(status_code=exc.code if 400 <= exc.code < 600 else 502, detail=detail) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Unable to reach OpenRouter: {exc}") from exc

    choices = data.get("choices") or []
    reply = ""
    if choices and isinstance(choices[0], dict):
        msg_obj = choices[0].get("message") or {}
        if isinstance(msg_obj, dict):
            raw_content = msg_obj.get("content")
            if isinstance(raw_content, list):
                reply = "\n".join(
                    str(p.get("text") or p.get("content") or "") if isinstance(p, dict) else str(p)
                    for p in raw_content
                ).strip()
            else:
                reply = str(raw_content or "").strip()
            if not reply:
                reply = str(msg_obj.get("reasoning") or msg_obj.get("reasoning_content") or "").strip()
    if not reply:
        raise HTTPException(status_code=502, detail="OpenRouter returned an empty completion.")

    return {
        "reply": reply,
        "model": data.get("model") or model_slug,
        "usage": data.get("usage") or {},
    }


@app.post("/api/expenses/toggle-month")
def toggle_monthly_status(expense_id: str, month: str, is_paid: Optional[bool] = None):
    ts = now_utc_iso()
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM monthly_records WHERE expense_id = ? AND month = ?",
            (expense_id, month),
        ).fetchone()
        if row:
            next_paid = (0 if row["is_paid"] else 1) if is_paid is None else (1 if is_paid else 0)
            status = "Done" if next_paid else "Pending"
            conn.execute(
                "UPDATE monthly_records SET is_paid = ?, status = ?, updated_at = ?, is_deleted = 0 WHERE id = ?",
                (next_paid, status, ts, row["id"]),
            )
            record_id = row["id"]
        else:
            next_paid = 1 if (is_paid is None or is_paid) else 0
            status = "Done" if next_paid else "Pending"
            record_id = f"mr-{expense_id}-{month.lower()}"
            exp_row = conn.execute("SELECT amount FROM expenses WHERE id = ?", (expense_id,)).fetchone()
            exp_amt = exp_row["amount"] if exp_row else 0.0
            conn.execute(
                "INSERT INTO monthly_records (id, expense_id, month, is_paid, status, amount, is_archived, updated_at, is_deleted) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0)",
                (record_id, expense_id, month, next_paid, status, exp_amt, ts),
            )
        updated = dict(conn.execute("SELECT * FROM monthly_records WHERE id = ?", (record_id,)).fetchone())
    return updated


@app.put("/api/expenses/{expense_id}")
def upsert_expense(expense_id: str, item: ExpenseItem):
    if item.id != expense_id:
        raise HTTPException(status_code=400, detail="ID mismatch")
    ts = now_utc_iso()
    data = item.model_dump()
    data["updated_at"] = ts
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO expenses (id, row_order, expense, category, amount, mode, charges, active, remarks, renewal_note, ended_from_month, updated_at, is_deleted)
            VALUES (:id, :row_order, :expense, :category, :amount, :mode, :charges, :active, :remarks, :renewal_note, :ended_from_month, :updated_at, :is_deleted)
            ON CONFLICT(id) DO UPDATE SET
                row_order=excluded.row_order,
                expense=excluded.expense,
                category=excluded.category,
                amount=excluded.amount,
                mode=excluded.mode,
                charges=excluded.charges,
                active=excluded.active,
                remarks=excluded.remarks,
                renewal_note=excluded.renewal_note,
                ended_from_month=excluded.ended_from_month,
                updated_at=excluded.updated_at,
                is_deleted=excluded.is_deleted
            """,
            data,
        )
    return data


def _latest_apk_version() -> str:
    return os.environ.get("FINTRACK_LATEST_APK_VERSION", "2.0.0")


def _resolve_apk_path() -> Optional[Path]:
    candidates = [
        Path("/app/apk_releases/app-release.apk"),
        Path("./frontend/android/app/build/outputs/apk/release/app-release.apk"),
        Path("../frontend/android/app/build/outputs/apk/release/app-release.apk"),
        Path("/app/apk_releases/app-debug.apk"),
        Path("./frontend/android/app/build/outputs/apk/debug/app-debug.apk"),
        Path("../frontend/android/app/build/outputs/apk/debug/app-debug.apk"),
    ]
    for p in candidates:
        if p.exists() and p.is_file():
            return p
    return None


@app.get("/api/app/version")
def app_version():
    latest_version = _latest_apk_version()
    apk_path = _resolve_apk_path()
    if apk_path:
        stat = apk_path.stat()
        updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        return {
            "latest_version": latest_version,
            "apk_available": True,
            "apk_size_bytes": stat.st_size,
            "apk_updated_at": updated_at,
            "download_url": "/api/app/apk",
        }
    return {
        "latest_version": latest_version,
        "apk_available": False,
        "apk_size_bytes": 0,
        "apk_updated_at": "",
        "download_url": "/api/app/apk",
    }


@app.get("/api/app/apk")
def download_apk():
    apk_path = _resolve_apk_path()
    if not apk_path:
        raise HTTPException(status_code=404, detail="APK release not found on server")
    latest_version = _latest_apk_version()
    return FileResponse(
        path=str(apk_path),
        media_type="application/vnd.android.package-archive",
        filename=f"FinTrack-v{latest_version}.apk",
    )


@app.put("/api/credit-cards/{card_id}")
def upsert_credit_card(card_id: str, item: CreditCardItem):
    if item.id != card_id:
        raise HTTPException(status_code=400, detail="ID mismatch")
    ts = now_utc_iso()
    data = item.model_dump()
    data["updated_at"] = ts
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO credit_cards (
                id, row_order, card, type, network, card_limit, status, statement_gen, bill_due,
                amount_due, payment_status, payment_date, card_visual_theme, image_url, annual_fee,
                fee_waiver_rule, reward_rate_summary, key_perks, fine_print_decoded, last_fetched_at,
                updated_at, is_deleted
            )
            VALUES (
                :id, :row_order, :card, :type, :network, :card_limit, :status, :statement_gen, :bill_due,
                :amount_due, :payment_status, :payment_date, :card_visual_theme, :image_url, :annual_fee,
                :fee_waiver_rule, :reward_rate_summary, :key_perks, :fine_print_decoded, :last_fetched_at,
                :updated_at, :is_deleted
            )
            ON CONFLICT(id) DO UPDATE SET
                row_order=excluded.row_order,
                card=excluded.card,
                type=excluded.type,
                network=excluded.network,
                card_limit=excluded.card_limit,
                status=excluded.status,
                statement_gen=excluded.statement_gen,
                bill_due=excluded.bill_due,
                amount_due=excluded.amount_due,
                payment_status=excluded.payment_status,
                payment_date=excluded.payment_date,
                card_visual_theme=excluded.card_visual_theme,
                image_url=excluded.image_url,
                annual_fee=excluded.annual_fee,
                fee_waiver_rule=excluded.fee_waiver_rule,
                reward_rate_summary=excluded.reward_rate_summary,
                key_perks=excluded.key_perks,
                fine_print_decoded=excluded.fine_print_decoded,
                last_fetched_at=excluded.last_fetched_at,
                updated_at=excluded.updated_at,
                is_deleted=excluded.is_deleted
            """,
            data,
        )
    return data


def _fetch_card_og_image(url: str) -> str:
    if not url:
        return ""
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml",
        },
    )
    with urllib.request.urlopen(req, timeout=3.0) as resp:
        html = resp.read(120_000).decode("utf-8", errors="ignore")
    m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']', html, re.I)
    if not m:
        m = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']', html, re.I)
    if m:
        img = m.group(1).strip()
        if img.startswith("http"):
            return img
    return ""


@app.post("/api/cards/refresh-intel")
def refresh_cards_intel():
    ts = now_utc_iso()
    online_fetched = 0
    refreshed_count = 0

    with db_session() as conn:
        cards = rows_to_dicts(
            conn.execute("SELECT * FROM credit_cards WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )
        for card in cards:
            intel = get_default_card_intel(card["card"])
            fetched_image = card.get("image_url") or ""
            official_url = CARD_OFFICIAL_URLS.get(card["card"], "")
            if official_url:
                try:
                    og_img = _fetch_card_og_image(official_url)
                    if og_img:
                        fetched_image = og_img
                        online_fetched += 1
                except Exception:
                    pass

            conn.execute(
                """
                UPDATE credit_cards SET
                    card_visual_theme = ?,
                    image_url = ?,
                    annual_fee = ?,
                    fee_waiver_rule = ?,
                    reward_rate_summary = ?,
                    key_perks = ?,
                    fine_print_decoded = ?,
                    last_fetched_at = ?,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    intel["card_visual_theme"],
                    fetched_image,
                    intel["annual_fee"],
                    intel["fee_waiver_rule"],
                    intel["reward_rate_summary"],
                    intel["key_perks"],
                    intel["fine_print_decoded"],
                    ts,
                    ts,
                    card["id"],
                ),
            )
            refreshed_count += 1

        updated_cards = rows_to_dicts(
            conn.execute("SELECT * FROM credit_cards WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
        )

    return {
        "refreshed_count": refreshed_count,
        "online_fetched": online_fetched,
        "last_fetched_at": ts,
        "cards": updated_cards,
    }


@app.put("/api/payment-modes/{mode_id}")
def upsert_payment_mode(mode_id: str, item: PaymentModeItem):
    if item.id != mode_id:
        raise HTTPException(status_code=400, detail="ID mismatch")
    ts = now_utc_iso()
    data = item.model_dump()
    data["updated_at"] = ts
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO payment_modes (id, row_order, name, type, monthly_limit, amount_used, remaining_balance, tx_count, notes, updated_at, is_deleted)
            VALUES (:id, :row_order, :name, :type, :monthly_limit, :amount_used, :remaining_balance, :tx_count, :notes, :updated_at, :is_deleted)
            ON CONFLICT(id) DO UPDATE SET
                row_order=excluded.row_order,
                name=excluded.name,
                type=excluded.type,
                monthly_limit=excluded.monthly_limit,
                amount_used=excluded.amount_used,
                remaining_balance=excluded.remaining_balance,
                tx_count=excluded.tx_count,
                notes=excluded.notes,
                updated_at=excluded.updated_at,
                is_deleted=excluded.is_deleted
            """,
            data,
        )
    return data


@app.put("/api/notes-vouchers/{nv_id}")
def upsert_note_voucher(nv_id: str, item: NoteVoucherItem):
    if item.id != nv_id:
        raise HTTPException(status_code=400, detail="ID mismatch")
    ts = now_utc_iso()
    data = item.model_dump()
    data["updated_at"] = ts
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO notes_and_vouchers (id, row_order, kind, title, content, total_amount, used_amount, remaining_amount, updated_at, is_deleted)
            VALUES (:id, :row_order, :kind, :title, :content, :total_amount, :used_amount, :remaining_amount, :updated_at, :is_deleted)
            ON CONFLICT(id) DO UPDATE SET
                row_order=excluded.row_order,
                kind=excluded.kind,
                title=excluded.title,
                content=excluded.content,
                total_amount=excluded.total_amount,
                used_amount=excluded.used_amount,
                remaining_amount=excluded.remaining_amount,
                updated_at=excluded.updated_at,
                is_deleted=excluded.is_deleted
            """,
            data,
        )
    return data


@app.get("/api/export/csv")
def export_csv(dataset: str = Query(default="expenses", pattern="^(expenses|cards|modes|notes|all)$")):
    buf = io.StringIO()
    writer = csv.writer(buf)

    with db_session() as conn:
        dynamic_months = get_dynamic_months(conn)
        if dataset in ("expenses", "all"):
            if dataset == "all":
                writer.writerow(["=== EXPENSES & MONTHLY TRACKING ==="])
            expenses = rows_to_dicts(
                conn.execute("SELECT * FROM expenses WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            mr_rows = rows_to_dicts(conn.execute("SELECT * FROM monthly_records WHERE is_deleted = 0").fetchall())
            mr_lookup = {(r["expense_id"], r["month"]): r["status"] for r in mr_rows}

            writer.writerow(["Expense", "Category", "Amount", "Mode", "Charges", "Active", "Remarks", "RenewalNote", *dynamic_months])
            for e in expenses:
                month_vals = [
                    "Done" if mr_lookup.get((e["id"], m)) == "Done" else ""
                    for m in dynamic_months
                ]
                writer.writerow(sanitize_csv_row([
                    e["expense"], e["category"], e["amount"], e["mode"],
                    e["charges"], e["active"], e["remarks"], e["renewal_note"], *month_vals,
                ]))

        if dataset in ("cards", "all"):
            if dataset == "all":
                writer.writerow([])
                writer.writerow(["=== CREDIT CARDS ==="])
            cards = rows_to_dicts(
                conn.execute("SELECT * FROM credit_cards WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            writer.writerow(["Card", "Type", "Network", "Limit", "Status", "Statement Gen", "Bill Due", "Amount Due", "Payment Status", "Payment Date"])
            for c in cards:
                writer.writerow(sanitize_csv_row([
                    c["card"], c["type"], c["network"], c["card_limit"], c["status"],
                    c["statement_gen"] or "", c["bill_due"] or "", c["amount_due"],
                    "TRUE" if c["payment_status"] else "FALSE", c["payment_date"],
                ]))

        if dataset in ("modes", "all"):
            if dataset == "all":
                writer.writerow([])
                writer.writerow(["=== PAYMENT MODES ==="])
            modes = rows_to_dicts(
                conn.execute("SELECT * FROM payment_modes WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            writer.writerow(["Name", "Type", "Monthly Limit", "Amount Used", "Remaining Balance", "Count", "Notes"])
            for m in modes:
                writer.writerow(sanitize_csv_row([
                    m["name"], m["type"], m["monthly_limit"], m["amount_used"],
                    m["remaining_balance"], m["tx_count"], m["notes"],
                ]))

        if dataset in ("notes", "all"):
            if dataset == "all":
                writer.writerow([])
                writer.writerow(["=== NOTES & VOUCHERS ==="])
            nvs = rows_to_dicts(
                conn.execute("SELECT * FROM notes_and_vouchers WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            writer.writerow(["Kind", "Title", "Content", "Total Amount", "Used Amount", "Remaining Amount"])
            for nv in nvs:
                writer.writerow(sanitize_csv_row([
                    nv["kind"], nv["title"], nv["content"],
                    nv["total_amount"], nv["used_amount"], nv["remaining_amount"],
                ]))

    filename = f"fintrack_{dataset}_backup.csv"
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
