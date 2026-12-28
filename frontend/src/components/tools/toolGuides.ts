import type { ActiveTool } from "./toolRegistry";

export const GUIDE_BY_TOOL: Record<
  ActiveTool,
  { heading: string; items: { title: string; desc: string }[] }
> = {
  emi: {
    heading: "Guide: EMI Calculator & Saved Loan Profiles",
    items: [
      {
        title: "Segmented Focus Views",
        desc: "Switch cleanly between Inputs, Result, Breakup (pinned amortization table), and Profiles — tap Back or ← Tools to unwind step by step.",
      },
      {
        title: "Monthly + Annual Prepayments",
        desc: "Combine monthly prepayments with annual lump sums and toggle Yearly vs. Month-by-Month schedules to see exact months & interest saved.",
      },
      {
        title: "Guided Loan Profiles",
        desc: "Create saved loans offline with a 3-step wizard (Basics → Prepayments → Parked Pool) and compare keeping cash invested vs. prepaying.",
      },
    ],
  },
  sip: {
    heading: "Guide: SIP, Step-Up SIP & Lumpsum",
    items: [
      {
        title: "Segmented Focus Views",
        desc: "Move cleanly between Inputs, Result, Table (pinned year breakdown), and Compare (Standard vs +10% Step-Up vs Real Value).",
      },
      {
        title: "Three Wealth Modes",
        desc: "Switch between fixed Monthly SIP, Step-Up SIP (auto-increase contribution every year), and one-time Lumpsum compounding.",
      },
      {
        title: "Inflation-Adjusted Real Value",
        desc: "Toggle Real Value to discount future corpus into today's purchasing power in Indian ₹ Lakh/Crore notation.",
      },
    ],
  },
  swp: {
    heading: "Guide: Systematic Withdrawal Plan (SWP)",
    items: [
      {
        title: "Segmented Focus Views",
        desc: "Jump between Inputs, Result, Schedule (pinned cashflow table), and Stress (-2% / Base / +2% return runway test).",
      },
      {
        title: "Perpetual vs. Depleting Runway",
        desc: "See if returns sustain withdrawals indefinitely (1,200+ months) or inspect the exact exhaustion month when draws exceed returns.",
      },
      {
        title: "Year-by-Year Cashflow",
        desc: "Review pinned-year opening balance, annual withdrawals, returns earned, and closing corpus across your chosen horizon.",
      },
    ],
  },
  "prepay-vs-invest": {
    heading: "Guide: Prepay Loan vs. Invest Extra Cash",
    items: [
      {
        title: "Segmented Focus Views",
        desc: "Review Inputs, Result verdict, Breakdown details, and Sensitivity (-2% / Base / +2% vs loan rate) from the single top bar.",
      },
      {
        title: "Guaranteed vs. Market Return",
        desc: "Compares risk-free interest saved by prepaying debt against market compounding over the exact same Years or Months horizon.",
      },
      {
        title: "Pre-Tax Consideration",
        desc: "Figures are pre-tax—factor in investment capital gains tax and any home-loan deductions before making your final call.",
      },
    ],
  },
  "real-value": {
    heading: "Guide: Real Value Projector (Purchasing Power)",
    items: [
      {
        title: "3-Step Guided Setup",
        desc: "Pick an asset class, set Value & Horizon, then tune Inflation & Asset Rate before opening the Result Canvas.",
      },
      {
        title: "Nominal vs. Today's ₹ Power",
        desc: "See how inflation erodes idle Cash, whether Gold/Property outpace CPI, or how vehicles depreciate alongside inflation.",
      },
      {
        title: "Chart, Table & Cross-Asset Check",
        desc: "Inspect one responsive Nominal vs. Real SVG chart, the pinned-year projection table, and side-by-side Cross-Asset comparison on mobile and desktop.",
      },
    ],
  },
  goals: {
    heading: "Guide: Goal Profiles & Multi-Goal Tracker",
    items: [
      {
        title: "Tracker & Quick Calculator Split",
        desc: "Use the top switcher to move cleanly between your saved Goal Tracker and the reverse Quick Goal Calculator.",
      },
      {
        title: "2-Step Goal Wizard & Check-Ins",
        desc: "Add or edit goals in two calm steps (Target → Starting Position) and log annual balances with full history inside the Check-In sheet.",
      },
      {
        title: "Offline-First Sync",
        desc: "Profiles, goals, and check-in logs save immediately to IndexedDB and sync to laptop SQLite over Wi-Fi or Tailscale.",
      },
    ],
  },
  "daily-ledger": {
    heading: "Guide: Daily Expense Ledger Notebook",
    items: [
      {
        title: "Icon-First Day Sheets",
        desc: "Tap any calendar day to log variable daily expenses. Hover (desktop) or press-and-hold (Android) any icon to reveal its category label.",
      },
      {
        title: "Pin Fields & Multi-Entries (+)",
        desc: "Pin everyday categories so they appear across every day of the month, and tap + on any field to add multiple separate amounts under one category.",
      },
      {
        title: "Offline Auto-Save & Category Summary",
        desc: "Edits auto-save locally to IndexedDB and sync to laptop SQLite over Wi-Fi. Expand the Monthly Category Summary arrow below the calendar once expenses are logged.",
      },
    ],
  },
  "strategy-ledger": {
    heading: "Guide: Strategy Ledger, Auto-CMP & What-If Simulator",
    items: [
      {
        title: "1. Pick Strategy & Log EOD Action",
        desc: "Filter by 7 Bar or InvestingPro, swipe ‹ › between strategies, and tap + Log Action to record Buy, Top Up, Exit, or Dividend trades offline.",
      },
      {
        title: "2. Double-Tap Holdings ↔ History",
        desc: "Double-tap the strategy card to open Holdings (with inline CMP edits & Ticker Overlap), then swipe right ↔ left to move seamlessly between Holdings & History.",
      },
      {
        title: "3. Swipe ↑ Performance & What-If",
        desc: "Swipe up on the strategy card (or tap ↑ Simulator) to inspect the performance breakdown and test capital allocations & assumed return rates.",
      },
    ],
  },
};
