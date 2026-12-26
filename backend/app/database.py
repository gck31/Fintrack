import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

DEFAULT_DB_PATH = Path(os.environ.get("FINTRACK_DB_PATH", "/app/data/finance.db"))
if not DEFAULT_DB_PATH.parent.exists() and Path("./data").exists():
    DEFAULT_DB_PATH = Path("./data/finance.db")


def get_db_path() -> Path:
    env_path = os.environ.get("FINTRACK_DB_PATH")
    if env_path:
        path = Path(env_path)
    elif Path("/app/data").exists():
        path = Path("/app/data/finance.db")
    else:
        path = Path("./data/finance.db")
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(get_db_path()), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    row_order INTEGER NOT NULL DEFAULT 0,
    expense TEXT NOT NULL,
    category TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    mode TEXT NOT NULL DEFAULT '',
    charges REAL NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    remarks TEXT NOT NULL DEFAULT '',
    renewal_note TEXT NOT NULL DEFAULT '',
    ended_from_month TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS monthly_records (
    id TEXT PRIMARY KEY,
    expense_id TEXT NOT NULL,
    month TEXT NOT NULL,
    is_paid INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Pending',
    amount REAL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    UNIQUE(expense_id, month)
);

CREATE INDEX IF NOT EXISTS idx_monthly_records_month ON monthly_records(month);
CREATE INDEX IF NOT EXISTS idx_monthly_records_expense ON monthly_records(expense_id);

CREATE TABLE IF NOT EXISTS credit_cards (
    id TEXT PRIMARY KEY,
    row_order INTEGER NOT NULL DEFAULT 0,
    card TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT '',
    network TEXT NOT NULL DEFAULT '',
    card_limit REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Active',
    statement_gen INTEGER,
    bill_due INTEGER,
    amount_due REAL NOT NULL DEFAULT 0,
    payment_status INTEGER NOT NULL DEFAULT 0,
    payment_date TEXT NOT NULL DEFAULT '',
    card_visual_theme TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    annual_fee TEXT NOT NULL DEFAULT '',
    fee_waiver_rule TEXT NOT NULL DEFAULT '',
    reward_rate_summary TEXT NOT NULL DEFAULT '',
    key_perks TEXT NOT NULL DEFAULT '[]',
    fine_print_decoded TEXT NOT NULL DEFAULT '[]',
    last_fetched_at TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS card_payment_logs (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL,
    card_name TEXT NOT NULL,
    amount_paid REAL NOT NULL DEFAULT 0,
    billing_month TEXT NOT NULL DEFAULT '',
    paid_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_card_payment_logs_card ON card_payment_logs(card_id);

CREATE TABLE IF NOT EXISTS months_meta (
    id TEXT PRIMARY KEY,
    month TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    settled_at TEXT NOT NULL DEFAULT '',
    rollover_summary TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_months_meta_sort ON months_meta(sort_order);

CREATE TABLE IF NOT EXISTS payment_modes (
    id TEXT PRIMARY KEY,
    row_order INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT '',
    monthly_limit REAL NOT NULL DEFAULT 0,
    amount_used REAL NOT NULL DEFAULT 0,
    remaining_balance REAL NOT NULL DEFAULT 0,
    tx_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS notes_and_vouchers (
    id TEXT PRIMARY KEY,
    row_order INTEGER NOT NULL DEFAULT 0,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    total_amount REAL NOT NULL DEFAULT 0,
    used_amount REAL NOT NULL DEFAULT 0,
    remaining_amount REAL NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tag_colors (
    id TEXT PRIMARY KEY,
    tag_name TEXT NOT NULL UNIQUE,
    tag_type TEXT NOT NULL DEFAULT 'mode',
    color_hex TEXT NOT NULL DEFAULT '#10B981',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS loan_profiles (
    id TEXT PRIMARY KEY,
    row_order INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    principal REAL NOT NULL DEFAULT 0,
    annual_rate REAL NOT NULL DEFAULT 0,
    tenure_months INTEGER NOT NULL DEFAULT 240,
    schedule_view TEXT NOT NULL DEFAULT 'yearly',
    parked_pool_amount REAL NOT NULL DEFAULT 0,
    expected_park_return_pct REAL NOT NULL DEFAULT 0,
    custom_prepayments TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS goal_profiles (
    id TEXT PRIMARY KEY,
    row_order INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL,
    row_order INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    target_amount REAL NOT NULL DEFAULT 0,
    current_value REAL NOT NULL DEFAULT 0,
    target_years INTEGER NOT NULL DEFAULT 5,
    is_actively_investing INTEGER NOT NULL DEFAULT 0,
    monthly_sip REAL NOT NULL DEFAULT 0,
    value_logs TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_goals_profile ON goals(profile_id);

CREATE TABLE IF NOT EXISTS wallet_history_logs (
    id TEXT PRIMARY KEY,
    voucher_id TEXT NOT NULL,
    wallet_name TEXT NOT NULL,
    previous_balance REAL NOT NULL DEFAULT 0,
    new_balance REAL NOT NULL DEFAULT 0,
    delta REAL NOT NULL DEFAULT 0,
    month_label TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    changed_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_wallet_history_voucher ON wallet_history_logs(voucher_id);

CREATE TABLE IF NOT EXISTS daily_ledgers (
    id TEXT PRIMARY KEY,
    month_label TEXT NOT NULL UNIQUE,
    year INTEGER NOT NULL,
    month_num INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_daily_ledgers_ym ON daily_ledgers(year, month_num);

CREATE TABLE IF NOT EXISTS daily_ledger_pins (
    id TEXT PRIMARY KEY,
    month_label TEXT NOT NULL,
    category_key TEXT NOT NULL,
    category_label TEXT NOT NULL,
    icon_key TEXT NOT NULL DEFAULT 'tag',
    color_hex TEXT NOT NULL DEFAULT '#10B981',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_pinned INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_daily_ledger_pins_month ON daily_ledger_pins(month_label);

CREATE TABLE IF NOT EXISTS daily_ledger_entries (
    id TEXT PRIMARY KEY,
    month_label TEXT NOT NULL,
    date_str TEXT NOT NULL,
    day_num INTEGER NOT NULL,
    category_key TEXT NOT NULL,
    category_label TEXT NOT NULL,
    icon_key TEXT NOT NULL DEFAULT 'tag',
    color_hex TEXT NOT NULL DEFAULT '#10B981',
    amount REAL NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    entry_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_daily_ledger_entries_month ON daily_ledger_entries(month_label);
CREATE INDEX IF NOT EXISTS idx_daily_ledger_entries_date ON daily_ledger_entries(date_str);

CREATE TABLE IF NOT EXISTS investment_strategies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    source_group TEXT NOT NULL DEFAULT '7 Bar',
    broker TEXT NOT NULL DEFAULT 'Zerodha Kite',
    market TEXT NOT NULL DEFAULT 'IN',
    currency TEXT NOT NULL DEFAULT 'INR',
    strategy_type TEXT NOT NULL DEFAULT 'Short Term',
    target_budget REAL,
    per_stock_allocation REAL,
    review_end_date TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_investment_strategies_sort ON investment_strategies(sort_order);

CREATE TABLE IF NOT EXISTS strategy_trades (
    id TEXT PRIMARY KEY,
    strategy_id TEXT NOT NULL,
    ticker TEXT NOT NULL,
    stock_name TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    price REAL NOT NULL DEFAULT 0,
    fx_rate_inr REAL,
    trade_date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_strategy_trades_strategy ON strategy_trades(strategy_id);
CREATE INDEX IF NOT EXISTS idx_strategy_trades_date ON strategy_trades(trade_date);

CREATE TABLE IF NOT EXISTS strategy_holdings_cmp (
    id TEXT PRIMARY KEY,
    strategy_id TEXT NOT NULL,
    ticker TEXT NOT NULL,
    market TEXT NOT NULL DEFAULT 'IN',
    currency TEXT NOT NULL DEFAULT 'INR',
    cmp REAL NOT NULL DEFAULT 0,
    sector TEXT NOT NULL DEFAULT '',
    price_source TEXT NOT NULL DEFAULT 'manual',
    price_updated_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_strategy_holdings_cmp_strategy ON strategy_holdings_cmp(strategy_id);

CREATE TABLE IF NOT EXISTS strategy_quote_cache (
    cache_key TEXT PRIMARY KEY,
    symbol TEXT NOT NULL,
    market TEXT NOT NULL,
    currency TEXT NOT NULL,
    price REAL NOT NULL,
    sector TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    fetched_ts REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Other',
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'INR',
    billing_cycle TEXT NOT NULL DEFAULT 'monthly',
    custom_interval_months INTEGER,
    next_billing_date TEXT,
    auto_renew INTEGER NOT NULL DEFAULT 1,
    payment_source TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_next_billing ON subscriptions(next_billing_date);
"""


CREDIT_CARD_EXTRA_COLS = [
    ("card_visual_theme", "TEXT NOT NULL DEFAULT ''"),
    ("image_url", "TEXT NOT NULL DEFAULT ''"),
    ("annual_fee", "TEXT NOT NULL DEFAULT ''"),
    ("fee_waiver_rule", "TEXT NOT NULL DEFAULT ''"),
    ("reward_rate_summary", "TEXT NOT NULL DEFAULT ''"),
    ("key_perks", "TEXT NOT NULL DEFAULT '[]'"),
    ("fine_print_decoded", "TEXT NOT NULL DEFAULT '[]'"),
    ("last_fetched_at", "TEXT NOT NULL DEFAULT ''"),
]


EXPENSE_EXTRA_COLS = [
    ("ended_from_month", "TEXT NOT NULL DEFAULT ''"),
]

MONTHLY_RECORD_EXTRA_COLS = [
    ("amount", "REAL"),
    ("is_archived", "INTEGER NOT NULL DEFAULT 0"),
]

STRATEGY_HOLDINGS_CMP_EXTRA_COLS = [
    ("sector", "TEXT NOT NULL DEFAULT ''"),
]

STRATEGY_QUOTE_CACHE_EXTRA_COLS = [
    ("sector", "TEXT NOT NULL DEFAULT ''"),
]


ALLOWED_MIGRATION_TABLES = {
    "credit_cards",
    "expenses",
    "monthly_records",
    "strategy_holdings_cmp",
    "strategy_quote_cache",
}


def _ensure_columns(conn: sqlite3.Connection, table_name: str, extra_cols: list) -> None:
    if table_name not in ALLOWED_MIGRATION_TABLES:
        raise ValueError(f"Unsupported migration table: {table_name}")
    existing_cols = {
        row["name"] for row in conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    }
    for col_name, col_def in extra_cols:
        if col_name not in existing_cols:
            conn.execute(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(SCHEMA_SQL)
        _ensure_columns(conn, "credit_cards", CREDIT_CARD_EXTRA_COLS)
        _ensure_columns(conn, "expenses", EXPENSE_EXTRA_COLS)
        _ensure_columns(conn, "monthly_records", MONTHLY_RECORD_EXTRA_COLS)
        _ensure_columns(conn, "strategy_holdings_cmp", STRATEGY_HOLDINGS_CMP_EXTRA_COLS)
        _ensure_columns(conn, "strategy_quote_cache", STRATEGY_QUOTE_CACHE_EXTRA_COLS)
        # Backfill NULL monthly_records.amount from parent expenses.amount
        conn.execute(
            """
            UPDATE monthly_records
            SET amount = (SELECT amount FROM expenses WHERE expenses.id = monthly_records.expense_id)
            WHERE amount IS NULL
            """
        )
