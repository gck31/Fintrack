from typing import List, Optional
from pydantic import BaseModel, Field, field_validator


class ExpenseItem(BaseModel):
    id: str
    row_order: int = 0
    expense: str
    category: str
    amount: float = 0.0
    mode: str = ""
    charges: float = 0.0
    active: int = 1
    remarks: str = ""
    renewal_note: str = ""
    ended_from_month: str = ""
    updated_at: str
    is_deleted: int = 0


class MonthlyRecordItem(BaseModel):
    id: str
    expense_id: str
    month: str
    is_paid: int = 0
    status: str = "Pending"
    amount: Optional[float] = None
    is_archived: int = 0
    updated_at: str
    is_deleted: int = 0


class CreditCardItem(BaseModel):
    id: str
    row_order: int = 0
    card: str
    type: str = ""
    network: str = ""
    card_limit: float = 0.0
    status: str = "Active"
    statement_gen: Optional[int] = None
    bill_due: Optional[int] = None
    amount_due: float = 0.0
    payment_status: int = 0
    payment_date: str = ""
    card_visual_theme: str = ""
    image_url: str = ""
    annual_fee: str = ""
    fee_waiver_rule: str = ""
    reward_rate_summary: str = ""
    key_perks: str = "[]"
    fine_print_decoded: str = "[]"
    last_fetched_at: str = ""
    updated_at: str
    is_deleted: int = 0


class CardPaymentLogItem(BaseModel):
    id: str
    card_id: str
    card_name: str
    amount_paid: float = 0.0
    billing_month: str = ""
    paid_at: str
    updated_at: str
    is_deleted: int = 0


class MonthMetaItem(BaseModel):
    id: str
    month: str
    sort_order: int = 0
    status: str = "open"
    settled_at: str = ""
    rollover_summary: str = ""
    updated_at: str
    is_deleted: int = 0


class TagColorItem(BaseModel):
    id: str
    tag_name: str
    tag_type: str = "mode"
    color_hex: str = "#10B981"
    updated_at: str
    is_deleted: int = 0


class PaymentModeItem(BaseModel):
    id: str
    row_order: int = 0
    name: str
    type: str = ""
    monthly_limit: float = 0.0
    amount_used: float = 0.0
    remaining_balance: float = 0.0
    tx_count: int = 0
    notes: str = ""
    updated_at: str
    is_deleted: int = 0


class NoteVoucherItem(BaseModel):
    id: str
    row_order: int = 0
    kind: str  # 'cashback_rule' | 'card_note' | 'voucher'
    title: str
    content: str = ""
    total_amount: float = 0.0
    used_amount: float = 0.0
    remaining_amount: float = 0.0
    updated_at: str
    is_deleted: int = 0


class LoanProfileItem(BaseModel):
    id: str
    row_order: int = 0
    name: str
    principal: float = 0.0
    annual_rate: float = 0.0
    tenure_months: int = 240
    schedule_view: str = "yearly"
    parked_pool_amount: float = 0.0
    expected_park_return_pct: float = 0.0
    custom_prepayments: str = "[]"
    updated_at: str
    is_deleted: int = 0


class GoalProfileItem(BaseModel):
    id: str
    row_order: int = 0
    name: str
    updated_at: str
    is_deleted: int = 0


class GoalItem(BaseModel):
    id: str
    profile_id: str
    row_order: int = 0
    title: str
    target_amount: float = 0.0
    current_value: float = 0.0
    target_years: int = 5
    is_actively_investing: bool = False
    monthly_sip: float = 0.0
    value_logs: str = "[]"
    updated_at: str
    is_deleted: int = 0


class WalletHistoryLogItem(BaseModel):
    id: str
    voucher_id: str
    wallet_name: str
    previous_balance: float = 0.0
    new_balance: float = 0.0
    delta: float = 0.0
    month_label: str = ""
    note: str = ""
    changed_at: str
    updated_at: str
    is_deleted: int = 0


class DailyLedgerItem(BaseModel):
    id: str
    month_label: str
    year: int
    month_num: int
    created_at: str
    updated_at: str
    is_deleted: int = 0


class DailyLedgerPinItem(BaseModel):
    id: str
    month_label: str
    category_key: str
    category_label: str
    icon_key: str = "tag"
    color_hex: str = "#10B981"
    sort_order: int = 0
    is_pinned: int = 1
    updated_at: str
    is_deleted: int = 0


class DailyLedgerEntryItem(BaseModel):
    id: str
    month_label: str
    date_str: str
    day_num: int
    category_key: str
    category_label: str
    icon_key: str = "tag"
    color_hex: str = "#10B981"
    amount: float = 0.0
    note: str = ""
    entry_order: int = 0
    updated_at: str
    is_deleted: int = 0


class InvestmentStrategyItem(BaseModel):
    id: str
    name: str
    source_group: str = "7 Bar"
    broker: str = "Zerodha Kite"
    market: str = "IN"
    currency: str = "INR"
    strategy_type: str = "Short Term"
    target_budget: Optional[float] = None
    per_stock_allocation: Optional[float] = None
    review_end_date: Optional[str] = None
    status: str = "active"
    sort_order: int = 0
    created_at: str
    updated_at: str
    is_deleted: int = 0


class StrategyTradeItem(BaseModel):
    id: str
    strategy_id: str
    ticker: str
    stock_name: str = ""
    action: str
    quantity: float = 0.0
    price: float = 0.0
    fx_rate_inr: Optional[float] = None
    trade_date: str
    note: str = ""
    updated_at: str
    is_deleted: int = 0

    @field_validator("stock_name", "note", mode="before")
    @classmethod
    def _none_to_empty(cls, v):
        return "" if v is None else str(v)


class StrategyHoldingCmpItem(BaseModel):
    id: str
    strategy_id: str
    ticker: str
    market: str = "IN"
    currency: str = "INR"
    cmp: float = 0.0
    sector: str = ""
    price_source: str = "manual"
    price_updated_at: str
    updated_at: str
    is_deleted: int = 0

    @field_validator("sector", mode="before")
    @classmethod
    def _none_sector_to_empty(cls, v):
        return "" if v is None else str(v)


class StrategyQuoteRequestItem(BaseModel):
    ticker: str
    market: str = "IN"
    exchange_hint: Optional[str] = None


class StrategyQuoteRequest(BaseModel):
    items: List[StrategyQuoteRequestItem] = Field(default_factory=list, max_length=100)
    force: bool = False


class SubscriptionItem(BaseModel):
    id: str
    name: str
    category: str = "Other"
    amount: float = 0.0
    currency: str = "INR"
    billing_cycle: str = "monthly"
    custom_interval_months: Optional[int] = None
    next_billing_date: Optional[str] = None
    auto_renew: int = 1
    payment_source: Optional[str] = None
    status: str = "active"
    notes: Optional[str] = None
    created_at: str
    updated_at: str
    is_deleted: int = 0


class SyncPayload(BaseModel):
    client_id: str = "browser"
    last_synced_at: Optional[str] = None
    full_sync: bool = False
    override_server: bool = False
    expenses: List[ExpenseItem] = Field(default_factory=list)
    monthly_records: List[MonthlyRecordItem] = Field(default_factory=list)
    credit_cards: List[CreditCardItem] = Field(default_factory=list)
    payment_modes: List[PaymentModeItem] = Field(default_factory=list)
    notes_and_vouchers: List[NoteVoucherItem] = Field(default_factory=list)
    months_meta: List[MonthMetaItem] = Field(default_factory=list)
    card_payment_logs: List[CardPaymentLogItem] = Field(default_factory=list)
    tag_colors: List[TagColorItem] = Field(default_factory=list)
    loan_profiles: List[LoanProfileItem] = Field(default_factory=list)
    goal_profiles: List[GoalProfileItem] = Field(default_factory=list)
    goals: List[GoalItem] = Field(default_factory=list)
    wallet_history_logs: List[WalletHistoryLogItem] = Field(default_factory=list)
    daily_ledgers: List[DailyLedgerItem] = Field(default_factory=list)
    daily_ledger_pins: List[DailyLedgerPinItem] = Field(default_factory=list)
    daily_ledger_entries: List[DailyLedgerEntryItem] = Field(default_factory=list)
    investment_strategies: List[InvestmentStrategyItem] = Field(default_factory=list)
    strategy_trades: List[StrategyTradeItem] = Field(default_factory=list)
    strategy_holdings_cmp: List[StrategyHoldingCmpItem] = Field(default_factory=list)
    subscriptions: List[SubscriptionItem] = Field(default_factory=list)


class SyncStats(BaseModel):
    pushed_total: int = 0
    inserted: int = 0
    updated_from_client: int = 0
    kept_server: int = 0
    pulled_total: int = 0


class SyncChanges(BaseModel):
    expenses: List[ExpenseItem]
    monthly_records: List[MonthlyRecordItem]
    credit_cards: List[CreditCardItem]
    payment_modes: List[PaymentModeItem]
    notes_and_vouchers: List[NoteVoucherItem]
    months_meta: List[MonthMetaItem] = Field(default_factory=list)
    card_payment_logs: List[CardPaymentLogItem] = Field(default_factory=list)
    tag_colors: List[TagColorItem] = Field(default_factory=list)
    loan_profiles: List[LoanProfileItem] = Field(default_factory=list)
    goal_profiles: List[GoalProfileItem] = Field(default_factory=list)
    goals: List[GoalItem] = Field(default_factory=list)
    wallet_history_logs: List[WalletHistoryLogItem] = Field(default_factory=list)
    daily_ledgers: List[DailyLedgerItem] = Field(default_factory=list)
    daily_ledger_pins: List[DailyLedgerPinItem] = Field(default_factory=list)
    daily_ledger_entries: List[DailyLedgerEntryItem] = Field(default_factory=list)
    investment_strategies: List[InvestmentStrategyItem] = Field(default_factory=list)
    strategy_trades: List[StrategyTradeItem] = Field(default_factory=list)
    strategy_holdings_cmp: List[StrategyHoldingCmpItem] = Field(default_factory=list)
    subscriptions: List[SubscriptionItem] = Field(default_factory=list)


class SyncResponse(BaseModel):
    server_time: str
    stats: SyncStats
    changes: SyncChanges


class LanIpSettingRequest(BaseModel):
    lan_ip: str = ""


class ThemeSettingRequest(BaseModel):
    theme: str = "dark"


class AiChatMessage(BaseModel):
    role: str
    content: str


class AiChatRequest(BaseModel):
    messages: List[AiChatMessage] = Field(min_length=1, max_length=40)
    model: str = "meta-llama/llama-3.3-70b-instruct:free"
    api_key: Optional[str] = None
    temperature: float = Field(default=0.4, ge=0.0, le=2.0)
    max_tokens: int = Field(default=1024, ge=1, le=4096)

