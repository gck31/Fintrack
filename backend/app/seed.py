import csv
import os
from pathlib import Path
from typing import List

from .card_intel import get_default_card_intel
from .database import db_session
from .utils import month_to_sort_order, now_utc_iso, parse_currency, parse_int_or_none, slugify

SEED_BASELINE_TS = "2025-02-01T00:00:00.000Z"

INITIAL_SEED_MONTHS: List[str] = [
    "Feb-25", "Mar-25", "Apr-25", "May-25", "Jun-25", "Jul-25",
    "Aug-25", "Sep-25", "Oct-25", "Nov-25", "Dec-25",
    "Jan-26", "Feb-26", "Mar-26", "Apr-26", "May-26", "Jun-26",
    "Jul-26", "Aug-26", "Sep-26", "Oct-26", "Nov-26", "Dec-26",
]
MONTHS_ORDER = INITIAL_SEED_MONTHS


def resolve_seed_dir() -> Path:
    candidates: List[Path] = []
    env_dir = os.environ.get("SEED_DIR", "").strip()
    if env_dir:
        candidates.append(Path(env_dir))
    candidates.extend([
        Path("/app/seed-data"),
        Path("./seed-data"),
        Path("../seed-data"),
        Path("/app/seed_data"),
        Path("./seed_data"),
    ])
    for path in candidates:
        if path.exists() and path.is_dir():
            return path
    raise FileNotFoundError("Could not locate seed-data directory")


def seed_database(force: bool = False) -> dict:
    seed_dir = resolve_seed_dir()
    seeded_counts = {
        "expenses": 0,
        "monthly_records": 0,
        "credit_cards": 0,
        "payment_modes": 0,
        "notes_and_vouchers": 0,
    }

    with db_session() as conn:
        if force:
            conn.execute("DELETE FROM monthly_records")
            conn.execute("DELETE FROM expenses")
            conn.execute("DELETE FROM credit_cards")
            conn.execute("DELETE FROM payment_modes")
            conn.execute("DELETE FROM notes_and_vouchers")
            conn.execute("DELETE FROM goals")
            conn.execute("DELETE FROM goal_profiles")
            conn.execute("DELETE FROM loan_profiles")
            conn.execute("DELETE FROM strategy_holdings_cmp")
            conn.execute("DELETE FROM strategy_trades")
            conn.execute("DELETE FROM investment_strategies")

        # 1. Expenses + Monthly Records (rows 0..33 after header)
        exp_count = conn.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
        if exp_count == 0:
            exp_path = seed_dir / "Monthly Expenses - Expenses.csv"
            with exp_path.open("r", encoding="utf-8-sig", newline="") as f:
                reader = list(csv.reader(f))

            header = reader[0]
            month_cols = [(idx, col.strip()) for idx, col in enumerate(header) if col.strip() in MONTHS_ORDER]
            data_rows = reader[1:35]  # rows 0 to 33 (34 expense items)

            for idx, row in enumerate(data_rows):
                if not row or not row[0].strip():
                    continue
                name = row[0].strip()
                category = row[1].strip() if len(row) > 1 else "Other"
                amount = parse_currency(row[2]) if len(row) > 2 else 0.0
                mode = row[3].strip() if len(row) > 3 else ""
                charges = parse_currency(row[4]) if len(row) > 4 else 0.0
                active = int(float(row[5].strip())) if len(row) > 5 and row[5].strip() else 1
                remarks = row[6].strip() if len(row) > 6 else ""

                # Columns 30..32 hold renewal/EMI notes; columns >= 33 are summary table (ignored)
                extra_notes = [
                    row[c].strip()
                    for c in range(30, min(33, len(row)))
                    if row[c].strip()
                ]
                renewal_note = " · ".join(extra_notes)

                exp_id = f"exp-{idx + 1:02d}-{slugify(name)}-{slugify(category)}"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO expenses
                    (id, row_order, expense, category, amount, mode, charges, active, remarks, renewal_note, ended_from_month, updated_at, is_deleted)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 0)
                    """,
                    (
                        exp_id,
                        idx,
                        name,
                        category,
                        amount,
                        mode,
                        charges,
                        active,
                        remarks,
                        renewal_note,
                        SEED_BASELINE_TS,
                    ),
                )
                seeded_counts["expenses"] += 1

                for col_idx, month_label in month_cols:
                    cell_val = row[col_idx].strip() if col_idx < len(row) else ""
                    is_paid = 1 if cell_val.lower() == "done" else 0
                    status = "Done" if is_paid else "Pending"
                    mr_id = f"mr-{exp_id}-{slugify(month_label)}"
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO monthly_records
                        (id, expense_id, month, is_paid, status, amount, is_archived, updated_at, is_deleted)
                        VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0)
                        """,
                        (mr_id, exp_id, month_label, is_paid, status, amount, SEED_BASELINE_TS),
                    )
                    seeded_counts["monthly_records"] += 1

        # 2. Credit Cards (all 9 cards)
        cc_count = conn.execute("SELECT COUNT(*) FROM credit_cards").fetchone()[0]
        if cc_count == 0:
            cc_path = seed_dir / "Monthly Expenses - Credit Card.csv"
            with cc_path.open("r", encoding="utf-8-sig", newline="") as f:
                reader = list(csv.reader(f))

            for idx, row in enumerate(reader[1:]):
                if not row or not row[0].strip():
                    continue
                card_name = row[0].strip()
                card_id = f"cc-{idx + 1:02d}-{slugify(card_name)}"
                card_type = row[1].strip() if len(row) > 1 else ""
                network = row[2].strip() if len(row) > 2 else ""
                card_limit = parse_currency(row[3]) if len(row) > 3 else 0.0
                status = row[4].strip() if len(row) > 4 else "Active"
                statement_gen = parse_int_or_none(row[5]) if len(row) > 5 else None
                bill_due = parse_int_or_none(row[6]) if len(row) > 6 else None
                amount_due = parse_currency(row[7]) if len(row) > 7 else 0.0
                pay_raw = row[8].strip().upper() if len(row) > 8 else ""
                payment_status = 1 if pay_raw == "TRUE" else 0
                payment_date = row[9].strip() if len(row) > 9 else ""
                intel = get_default_card_intel(card_name)

                conn.execute(
                    """
                    INSERT OR IGNORE INTO credit_cards
                    (id, row_order, card, type, network, card_limit, status, statement_gen, bill_due, amount_due, payment_status, payment_date,
                     card_visual_theme, image_url, annual_fee, fee_waiver_rule, reward_rate_summary, key_perks, fine_print_decoded, last_fetched_at,
                     updated_at, is_deleted)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 0)
                    """,
                    (
                        card_id,
                        idx,
                        card_name,
                        card_type,
                        network,
                        card_limit,
                        status,
                        statement_gen,
                        bill_due,
                        amount_due,
                        payment_status,
                        payment_date,
                        intel["card_visual_theme"],
                        intel["image_url"],
                        intel["annual_fee"],
                        intel["fee_waiver_rule"],
                        intel["reward_rate_summary"],
                        intel["key_perks"],
                        intel["fine_print_decoded"],
                        SEED_BASELINE_TS,
                    ),
                )
                seeded_counts["credit_cards"] += 1

        # Backfill rich card intelligence on any existing cards missing metadata
        existing_cards = conn.execute(
            "SELECT id, card, reward_rate_summary, card_visual_theme FROM credit_cards WHERE is_deleted = 0"
        ).fetchall()
        for c in existing_cards:
            if not c["reward_rate_summary"] or not c["card_visual_theme"]:
                intel = get_default_card_intel(c["card"])
                conn.execute(
                    """
                    UPDATE credit_cards SET
                        card_visual_theme = ?,
                        annual_fee = ?,
                        fee_waiver_rule = ?,
                        reward_rate_summary = ?,
                        key_perks = ?,
                        fine_print_decoded = ?,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        intel["card_visual_theme"],
                        intel["annual_fee"],
                        intel["fee_waiver_rule"],
                        intel["reward_rate_summary"],
                        intel["key_perks"],
                        intel["fine_print_decoded"],
                        now_utc_iso(),
                        c["id"],
                    ),
                )

        # Ensure months_meta is seeded dynamically from initial months + any monthly_records
        mm_count = conn.execute("SELECT COUNT(*) FROM months_meta").fetchone()[0]
        if mm_count == 0:
            known_months = list(INITIAL_SEED_MONTHS)
            mr_months = conn.execute("SELECT DISTINCT month FROM monthly_records WHERE is_deleted = 0").fetchall()
            for r in mr_months:
                if r["month"] not in known_months:
                    known_months.append(r["month"])
            for m in known_months:
                mm_id = f"mm-{slugify(m)}"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO months_meta
                    (id, month, sort_order, status, settled_at, rollover_summary, updated_at, is_deleted)
                    VALUES (?, ?, ?, 'open', '', '', ?, 0)
                    """,
                    (mm_id, m, month_to_sort_order(m), SEED_BASELINE_TS),
                )

        # 3. Payment Modes (all 13 channels)
        mode_count = conn.execute("SELECT COUNT(*) FROM payment_modes").fetchone()[0]
        if mode_count == 0:
            modes_path = seed_dir / "Monthly Expenses - Modes.csv"
            with modes_path.open("r", encoding="utf-8-sig", newline="") as f:
                reader = list(csv.reader(f))

            for idx, row in enumerate(reader[1:]):
                if not row or not row[0].strip():
                    continue
                mode_name = row[0].strip()
                mode_id = f"mode-{idx + 1:02d}-{slugify(mode_name)}"
                mode_type = row[1].strip() if len(row) > 1 else ""
                monthly_limit = parse_currency(row[2]) if len(row) > 2 else 0.0
                amount_used = parse_currency(row[3]) if len(row) > 3 else 0.0
                remaining_balance = parse_currency(row[4]) if len(row) > 4 else 0.0
                tx_count = int(float(row[5].strip())) if len(row) > 5 and row[5].strip() else 0
                notes = row[7].strip() if len(row) > 7 else ""

                conn.execute(
                    """
                    INSERT OR IGNORE INTO payment_modes
                    (id, row_order, name, type, monthly_limit, amount_used, remaining_balance, tx_count, notes, updated_at, is_deleted)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                    """,
                    (
                        mode_id,
                        idx,
                        mode_name,
                        mode_type,
                        monthly_limit,
                        amount_used,
                        remaining_balance,
                        tx_count,
                        notes,
                        SEED_BASELINE_TS,
                    ),
                )
                seeded_counts["payment_modes"] += 1

        # 4. Notes & Vouchers
        nv_count = conn.execute("SELECT COUNT(*) FROM notes_and_vouchers").fetchone()[0]
        if nv_count == 0:
            notes_path = seed_dir / "Monthly Expenses - Notes.csv"
            with notes_path.open("r", encoding="utf-8-sig", newline="") as f:
                reader = list(csv.reader(f))

            order_idx = 0
            current_section = ""
            for row in reader:
                col0 = row[0].strip() if len(row) > 0 else ""
                col1 = row[1].strip() if len(row) > 1 else ""
                col2 = row[2].strip() if len(row) > 2 else ""

                if col0:
                    current_section = col0

                if not col0 and not col1 and not col2:
                    continue

                if current_section == "Voucher Expenses" and col1:
                    total_amt = parse_currency(col2)
                    nv_id = f"nv-voucher-{slugify(col1)}"
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO notes_and_vouchers
                        (id, row_order, kind, title, content, total_amount, used_amount, remaining_amount, updated_at, is_deleted)
                        VALUES (?, ?, 'voucher', ?, ?, ?, 0, ?, ?, 0)
                        """,
                        (
                            nv_id,
                            order_idx,
                            col1,
                            f"{col1} Voucher Balance",
                            total_amt,
                            total_amt,
                            SEED_BASELINE_TS,
                        ),
                    )
                    seeded_counts["notes_and_vouchers"] += 1
                    order_idx += 1
                elif current_section.startswith("For SBI Cashback CC") and col1:
                    nv_id = f"nv-rule-sbi-{order_idx + 1:02d}"
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO notes_and_vouchers
                        (id, row_order, kind, title, content, total_amount, used_amount, remaining_amount, updated_at, is_deleted)
                        VALUES (?, ?, 'cashback_rule', 'SBI Cashback CC', ?, 0, 0, 0, ?, 0)
                        """,
                        (nv_id, order_idx, col1, SEED_BASELINE_TS),
                    )
                    seeded_counts["notes_and_vouchers"] += 1
                    order_idx += 1
                elif col0 == "Regalia Gold":
                    nv_id = "nv-note-regalia-gold"
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO notes_and_vouchers
                        (id, row_order, kind, title, content, total_amount, used_amount, remaining_amount, updated_at, is_deleted)
                        VALUES (?, ?, 'card_note', 'Regalia Gold', ?, 0, 0, 0, ?, 0)
                        """,
                        (
                            nv_id,
                            order_idx,
                            col1 or "Monthly cap ₹50,000 · Track gold/milestone spends & reward points",
                            SEED_BASELINE_TS,
                        ),
                    )
                    seeded_counts["notes_and_vouchers"] += 1
                    order_idx += 1

        # 5. Default high-contrast Tag Colors
        tc_count = conn.execute("SELECT COUNT(*) FROM tag_colors").fetchone()[0]
        if tc_count == 0:
            default_tags = [
                ("SBI Cashback CC", "mode", "#10B981"),
                ("Amex", "mode", "#38BDF8"),
                ("HDFC Regalia Gold", "mode", "#F59E0B"),
                ("Swiggy HDFC", "mode", "#FB923C"),
                ("Indian UPI", "mode", "#818CF8"),
                ("HDFC UPI", "mode", "#6366F1"),
                ("IndusInd UPI", "mode", "#A78BFA"),
                ("UNI Gold X", "mode", "#FBBF24"),
                ("IndusInd CC", "mode", "#FB7185"),
                ("UPI", "mode", "#818CF8"),
                ("Cash", "mode", "#94A3B8"),
                ("AmazonPay", "remark", "#FBBF24"),
                ("PayzApp", "remark", "#A78BFA"),
                ("Mobikwik", "remark", "#22D3EE"),
            ]
            for tag_name, tag_type, color_hex in default_tags:
                tc_id = f"tc-{slugify(tag_name)}"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO tag_colors
                    (id, tag_name, tag_type, color_hex, updated_at, is_deleted)
                    VALUES (?, ?, ?, ?, ?, 0)
                    """,
                    (tc_id, tag_name, tag_type, color_hex, SEED_BASELINE_TS),
                )

        # 6. Starter Goal Profiles & Example Goals
        gp_count = conn.execute("SELECT COUNT(*) FROM goal_profiles").fetchone()[0]
        if gp_count == 0:
            starter_profiles = [
                ("gp-personal", 0, "Personal"),
                ("gp-retirement", 1, "Retirement"),
                ("gp-future-events", 2, "Future Events"),
            ]
            for gp_id, order_idx, name in starter_profiles:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO goal_profiles
                    (id, row_order, name, updated_at, is_deleted)
                    VALUES (?, ?, ?, ?, 0)
                    """,
                    (gp_id, order_idx, name, SEED_BASELINE_TS),
                )

            starter_goals = [
                ("goal-upskill-learning", "gp-personal", 0, "Upskill / Learning", 200000.0, 50000.0, 2, 1, 6000.0),
                ("goal-car-bike", "gp-personal", 1, "Car / Bike", 1200000.0, 250000.0, 4, 1, 15000.0),
                ("goal-home", "gp-personal", 2, "Home", 8000000.0, 1200000.0, 8, 1, 45000.0),
                ("goal-misc", "gp-retirement", 0, "Misc.", 25000000.0, 2500000.0, 20, 1, 30000.0),
                ("goal-marriage", "gp-future-events", 0, "Marriage — Goal", 2500000.0, 400000.0, 5, 1, 25000.0),
                ("goal-function-hall", "gp-future-events", 1, "Function Hall", 600000.0, 100000.0, 3, 0, 0.0),
            ]
            for gid, pid, order_idx, title, target, current, yrs, active_inv, sip in starter_goals:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO goals
                    (id, profile_id, row_order, title, target_amount, current_value, target_years, is_actively_investing, monthly_sip, value_logs, updated_at, is_deleted)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, 0)
                    """,
                    (gid, pid, order_idx, title, target, current, yrs, active_inv, sip, SEED_BASELINE_TS),
                )

        # 7. Starter Investment Strategies (10 strategies across InvestingPro, 7 Bar & Manual)
        strat_count = conn.execute("SELECT COUNT(*) FROM investment_strategies").fetchone()[0]
        if strat_count == 0:
            starter_strategies = [
                ("strat-invpro-bharat-smallcap", "Bharat Small Cap Gems", "InvestingPro", "Zerodha Kite", "IN", "INR", "Model Portfolio", 100000.0, 5000.0, "2027-12-05", "active", 0),
                ("strat-invpro-bharat-outperformers", "Bharat Market Outperformers", "InvestingPro", "Zerodha Kite", "IN", "INR", "Model Portfolio", 100000.0, 5000.0, "2027-12-05", "active", 1),
                ("strat-invpro-energy-elite", "Energy Elite", "InvestingPro", "INDmoney", "US", "USD", "Model Portfolio", None, None, "2027-12-05", "active", 2),
                ("strat-7bar-long-in", "7 Bar India - Long Term", "7 Bar", "Zerodha Kite", "IN", "INR", "Long Term", None, None, None, "active", 3),
                ("strat-7bar-short-in", "7 Bar India - Short Term", "7 Bar", "Zerodha Kite", "IN", "INR", "Short Term", None, None, None, "active", 4),
                ("strat-7bar-long-us", "7 Bar US - Long Term", "7 Bar", "INDmoney", "US", "USD", "Long Term", None, None, None, "active", 5),
                ("strat-7bar-short-us", "7 Bar US - Short Term", "7 Bar", "INDmoney", "US", "USD", "Short Term", None, None, None, "active", 6),
                ("strat-7bar-metals-smallcase", "Metals Smallcase (Goldcase & Silvercase)", "7 Bar", "Zerodha Kite", "IN", "INR", "Smallcase", None, None, None, "active", 7),
                ("strat-manual-in", "Manual Hold - India", "Manual", "Zerodha Kite", "IN", "INR", "Long Term", None, None, None, "active", 8),
                ("strat-manual-us", "Manual Hold - US", "Manual", "INDmoney", "US", "USD", "Long Term", None, None, None, "active", 9),
            ]
            for s_row in starter_strategies:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO investment_strategies (
                        id, name, source_group, broker, market, currency, strategy_type,
                        target_budget, per_stock_allocation, review_end_date, status,
                        sort_order, created_at, updated_at, is_deleted
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                    """,
                    (*s_row, SEED_BASELINE_TS, SEED_BASELINE_TS),
                )

    return seeded_counts
