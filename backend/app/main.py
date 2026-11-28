import csv
import io
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from .database import db_session, init_db
from .models import (
    CreditCardItem,
    ExpenseItem,
    MonthlyRecordItem,
    NoteVoucherItem,
    PaymentModeItem,
    SyncChanges,
    SyncPayload,
    SyncResponse,
    SyncStats,
)
from .seed import MONTHS_ORDER, seed_database
from .utils import discover_lan_ip, generate_qr_data_url, now_utc_iso


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    seed_database(force=False)
    yield


app = FastAPI(title="FinTrack Local-First API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def rows_to_dicts(rows) -> List[Dict[str, Any]]:
    return [dict(r) for r in rows]


def build_summary(conn) -> dict:
    expenses = rows_to_dicts(
        conn.execute("SELECT * FROM expenses WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
    )
    cards = rows_to_dicts(
        conn.execute("SELECT * FROM credit_cards WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
    )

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
        "months": MONTHS_ORDER,
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "server_time": now_utc_iso()}


@app.get("/api/bootstrap")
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
        summary = build_summary(conn)

    return {
        "server_time": now_utc_iso(),
        "expenses": expenses,
        "monthly_records": monthly_records,
        "credit_cards": credit_cards,
        "payment_modes": payment_modes,
        "notes_and_vouchers": notes_and_vouchers,
        "summary": summary,
    }


@app.get("/api/sync/qr")
def sync_qr(
    host: Optional[str] = Query(default=None, description="Optional host IP/domain override"),
    port: Optional[int] = Query(default=None, description="Frontend port override"),
):
    lan_ip, is_bridge = discover_lan_ip(host)
    frontend_port = port or int(os.environ.get("FRONTEND_PORT", "3000"))
    backend_port = int(os.environ.get("BACKEND_PORT", "8000"))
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
    }


TABLE_CONFIG = {
    "expenses": {
        "cols": ["id", "row_order", "expense", "category", "amount", "mode", "charges", "active", "remarks", "renewal_note", "updated_at", "is_deleted"],
        "model": ExpenseItem,
        "order_by": "row_order ASC",
    },
    "monthly_records": {
        "cols": ["id", "expense_id", "month", "is_paid", "status", "updated_at", "is_deleted"],
        "model": MonthlyRecordItem,
        "order_by": "id ASC",
    },
    "credit_cards": {
        "cols": ["id", "row_order", "card", "type", "network", "card_limit", "status", "statement_gen", "bill_due", "amount_due", "payment_status", "payment_date", "updated_at", "is_deleted"],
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
}


def merge_table(conn, table_name: str, incoming_items: list, last_synced_at: Optional[str], full_sync: bool, stats: SyncStats) -> list:
    cfg = TABLE_CONFIG[table_name]
    cols = cfg["cols"]
    placeholders = ", ".join(["?"] * len(cols))
    col_list = ", ".join(cols)
    update_assigns = ", ".join([f"{c} = ?" for c in cols[1:]])

    conflict_server_ids = set()

    for item in incoming_items:
        data = item.model_dump()
        row_id = data["id"]
        stats.pushed_total += 1
        existing = conn.execute(f"SELECT updated_at FROM {table_name} WHERE id = ?", (row_id,)).fetchone()
        if existing is None:
            values = [data[c] for c in cols]
            conn.execute(f"INSERT INTO {table_name} ({col_list}) VALUES ({placeholders})", values)
            stats.inserted += 1
        elif data["updated_at"] > existing["updated_at"]:
            values = [data[c] for c in cols[1:]] + [row_id]
            conn.execute(f"UPDATE {table_name} SET {update_assigns} WHERE id = ?", values)
            stats.updated_from_client += 1
        else:
            stats.kept_server += 1
            if data["updated_at"] < existing["updated_at"]:
                conflict_server_ids.add(row_id)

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


@app.post("/api/sync", response_model=SyncResponse)
def sync_bidirectional(payload: SyncPayload):
    stats = SyncStats()
    with db_session() as conn:
        changes = SyncChanges(
            expenses=merge_table(conn, "expenses", payload.expenses, payload.last_synced_at, payload.full_sync, stats),
            monthly_records=merge_table(conn, "monthly_records", payload.monthly_records, payload.last_synced_at, payload.full_sync, stats),
            credit_cards=merge_table(conn, "credit_cards", payload.credit_cards, payload.last_synced_at, payload.full_sync, stats),
            payment_modes=merge_table(conn, "payment_modes", payload.payment_modes, payload.last_synced_at, payload.full_sync, stats),
            notes_and_vouchers=merge_table(conn, "notes_and_vouchers", payload.notes_and_vouchers, payload.last_synced_at, payload.full_sync, stats),
        )
    return SyncResponse(server_time=now_utc_iso(), stats=stats, changes=changes)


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
            conn.execute(
                "INSERT INTO monthly_records (id, expense_id, month, is_paid, status, updated_at, is_deleted) VALUES (?, ?, ?, ?, ?, ?, 0)",
                (record_id, expense_id, month, next_paid, status, ts),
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
            INSERT INTO expenses (id, row_order, expense, category, amount, mode, charges, active, remarks, renewal_note, updated_at, is_deleted)
            VALUES (:id, :row_order, :expense, :category, :amount, :mode, :charges, :active, :remarks, :renewal_note, :updated_at, :is_deleted)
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
                updated_at=excluded.updated_at,
                is_deleted=excluded.is_deleted
            """,
            data,
        )
    return data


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
            INSERT INTO credit_cards (id, row_order, card, type, network, card_limit, status, statement_gen, bill_due, amount_due, payment_status, payment_date, updated_at, is_deleted)
            VALUES (:id, :row_order, :card, :type, :network, :card_limit, :status, :statement_gen, :bill_due, :amount_due, :payment_status, :payment_date, :updated_at, :is_deleted)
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
                updated_at=excluded.updated_at,
                is_deleted=excluded.is_deleted
            """,
            data,
        )
    return data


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
        if dataset in ("expenses", "all"):
            if dataset == "all":
                writer.writerow(["=== EXPENSES & MONTHLY TRACKING ==="])
            expenses = rows_to_dicts(
                conn.execute("SELECT * FROM expenses WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            mr_rows = rows_to_dicts(conn.execute("SELECT * FROM monthly_records WHERE is_deleted = 0").fetchall())
            mr_lookup = {(r["expense_id"], r["month"]): r["status"] for r in mr_rows}

            writer.writerow(["Expense", "Category", "Amount", "Mode", "Charges", "Active", "Remarks", "RenewalNote", *MONTHS_ORDER])
            for e in expenses:
                month_vals = [
                    "Done" if mr_lookup.get((e["id"], m)) == "Done" else ""
                    for m in MONTHS_ORDER
                ]
                writer.writerow([
                    e["expense"], e["category"], e["amount"], e["mode"],
                    e["charges"], e["active"], e["remarks"], e["renewal_note"], *month_vals,
                ])

        if dataset in ("cards", "all"):
            if dataset == "all":
                writer.writerow([])
                writer.writerow(["=== CREDIT CARDS ==="])
            cards = rows_to_dicts(
                conn.execute("SELECT * FROM credit_cards WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            writer.writerow(["Card", "Type", "Network", "Limit", "Status", "Statement Gen", "Bill Due", "Amount Due", "Payment Status", "Payment Date"])
            for c in cards:
                writer.writerow([
                    c["card"], c["type"], c["network"], c["card_limit"], c["status"],
                    c["statement_gen"] or "", c["bill_due"] or "", c["amount_due"],
                    "TRUE" if c["payment_status"] else "FALSE", c["payment_date"],
                ])

        if dataset in ("modes", "all"):
            if dataset == "all":
                writer.writerow([])
                writer.writerow(["=== PAYMENT MODES ==="])
            modes = rows_to_dicts(
                conn.execute("SELECT * FROM payment_modes WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            writer.writerow(["Name", "Type", "Monthly Limit", "Amount Used", "Remaining Balance", "Count", "Notes"])
            for m in modes:
                writer.writerow([
                    m["name"], m["type"], m["monthly_limit"], m["amount_used"],
                    m["remaining_balance"], m["tx_count"], m["notes"],
                ])

        if dataset in ("notes", "all"):
            if dataset == "all":
                writer.writerow([])
                writer.writerow(["=== NOTES & VOUCHERS ==="])
            nvs = rows_to_dicts(
                conn.execute("SELECT * FROM notes_and_vouchers WHERE is_deleted = 0 ORDER BY row_order ASC").fetchall()
            )
            writer.writerow(["Kind", "Title", "Content", "Total Amount", "Used Amount", "Remaining Amount"])
            for nv in nvs:
                writer.writerow([
                    nv["kind"], nv["title"], nv["content"],
                    nv["total_amount"], nv["used_amount"], nv["remaining_amount"],
                ])

    filename = f"fintrack_{dataset}_backup.csv"
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
