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
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS monthly_records (
    id TEXT PRIMARY KEY,
    expense_id TEXT NOT NULL,
    month TEXT NOT NULL,
    is_paid INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Pending',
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
    updated_at TEXT NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0
);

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
"""


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(SCHEMA_SQL)
