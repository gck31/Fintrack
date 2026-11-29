export interface CustomPrepaymentRule {
  month: number;
  amount: number;
}

export interface EmiInput {
  principal: number;
  annualRate: number;
  tenureMonths: number;
  monthlyPrepayment?: number;
  annualPrepayment?: number;
  customPrepayments?: CustomPrepaymentRule[];
}

export interface EmiMonthlyRow {
  month: number;
  year: number;
  openingBalance: number;
  emiPaid: number;
  scheduledPrincipal: number;
  prepaymentPaid: number;
  interestPaid: number;
  closingBalance: number;
}

export interface EmiYearlyRow {
  year: number;
  openingBalance: number;
  principalPaid: number;
  prepaymentPaid: number;
  interestPaid: number;
  closingBalance: number;
}

export interface EmiResult {
  monthlyEmi: number;
  totalInterest: number;
  totalPayable: number;
  totalPrepaid: number;
  baselineTotalInterest: number;
  interestSaved: number;
  actualMonths: number;
  monthsSaved: number;
  principalSharePct: number;
  interestSharePct: number;
  monthlySchedule: EmiMonthlyRow[];
  yearlySchedule: EmiYearlyRow[];
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function calculateEmiSchedule(input: EmiInput): EmiResult {
  const principal = Math.max(0, Number.isFinite(input.principal) ? input.principal : 0);
  const annualRate = Math.max(0, Number.isFinite(input.annualRate) ? input.annualRate : 0);
  const tenureMonths = Math.max(0, Math.round(Number.isFinite(input.tenureMonths) ? input.tenureMonths : 0));
  const monthlyPrepayment = Math.max(
    0,
    Number.isFinite(input.monthlyPrepayment ?? 0) ? (input.monthlyPrepayment ?? 0) : 0
  );
  const annualPrepayment = Math.max(
    0,
    Number.isFinite(input.annualPrepayment ?? 0) ? (input.annualPrepayment ?? 0) : 0
  );

  const customMap = new Map<number, number>();
  for (const rule of input.customPrepayments ?? []) {
    const m = Math.round(rule.month);
    const amt = Number.isFinite(rule.amount) ? rule.amount : 0;
    if (m >= 1 && amt > 0) {
      customMap.set(m, (customMap.get(m) ?? 0) + amt);
    }
  }

  if (principal <= 0 || tenureMonths <= 0) {
    return {
      monthlyEmi: 0,
      totalInterest: 0,
      totalPayable: 0,
      totalPrepaid: 0,
      baselineTotalInterest: 0,
      interestSaved: 0,
      actualMonths: 0,
      monthsSaved: 0,
      principalSharePct: 100,
      interestSharePct: 0,
      monthlySchedule: [],
      yearlySchedule: [],
    };
  }

  const monthlyRate = annualRate / 12 / 100;
  let monthlyEmi = 0;
  if (monthlyRate === 0) {
    monthlyEmi = principal / tenureMonths;
  } else {
    const factor = Math.pow(1 + monthlyRate, tenureMonths);
    monthlyEmi = (principal * monthlyRate * factor) / (factor - 1);
  }

  const baselineTotalInterest = Math.max(0, monthlyEmi * tenureMonths - principal);

  let balance = principal;
  let totalInterest = 0;
  let totalPrepaid = 0;
  let actualMonths = 0;
  const monthlySchedule: EmiMonthlyRow[] = [];
  const yearlyMap = new Map<number, EmiYearlyRow>();

  const maxMonths = tenureMonths + 12;
  while (balance > 0.005 && actualMonths < maxMonths) {
    actualMonths += 1;
    const year = Math.ceil(actualMonths / 12);
    const interest = balance * monthlyRate;
    const scheduledPrincipal = Math.min(balance, Math.max(0, monthlyEmi - interest));
    const afterScheduled = Math.max(0, balance - scheduledPrincipal);

    const extraThisMonth =
      monthlyPrepayment +
      (annualPrepayment > 0 && actualMonths % 12 === 0 ? annualPrepayment : 0) +
      (customMap.get(actualMonths) ?? 0);

    const prepay = Math.min(afterScheduled, extraThisMonth);
    const closingBalance = Math.max(0, afterScheduled - prepay);

    totalInterest += interest;
    totalPrepaid += prepay;

    monthlySchedule.push({
      month: actualMonths,
      year,
      openingBalance: round2(balance),
      emiPaid: round2(scheduledPrincipal + interest),
      scheduledPrincipal: round2(scheduledPrincipal),
      prepaymentPaid: round2(prepay),
      interestPaid: round2(interest),
      closingBalance: round2(closingBalance),
    });

    const existing = yearlyMap.get(year);
    if (!existing) {
      yearlyMap.set(year, {
        year,
        openingBalance: round2(balance),
        principalPaid: scheduledPrincipal,
        prepaymentPaid: prepay,
        interestPaid: interest,
        closingBalance: round2(closingBalance),
      });
    } else {
      existing.principalPaid += scheduledPrincipal;
      existing.prepaymentPaid += prepay;
      existing.interestPaid += interest;
      existing.closingBalance = round2(closingBalance);
    }

    balance = closingBalance;
  }

  const yearlySchedule = Array.from(yearlyMap.values()).map((row) => ({
    ...row,
    principalPaid: round2(row.principalPaid),
    prepaymentPaid: round2(row.prepaymentPaid),
    interestPaid: round2(row.interestPaid),
  }));

  const hasAnyPrepayment = monthlyPrepayment > 0 || annualPrepayment > 0 || customMap.size > 0;
  const roundedInterest = round2(totalInterest);
  const totalPayable = round2(principal + roundedInterest);
  const monthsSaved = hasAnyPrepayment ? Math.max(0, tenureMonths - actualMonths) : 0;
  const interestSaved = hasAnyPrepayment ? Math.max(0, round2(baselineTotalInterest - roundedInterest)) : 0;
  const principalSharePct = totalPayable > 0 ? round2((principal / totalPayable) * 100) : 100;
  const interestSharePct = totalPayable > 0 ? round2(100 - principalSharePct) : 0;

  return {
    monthlyEmi: round2(monthlyEmi),
    totalInterest: roundedInterest,
    totalPayable,
    totalPrepaid: round2(totalPrepaid),
    baselineTotalInterest: round2(baselineTotalInterest),
    interestSaved,
    actualMonths,
    monthsSaved,
    principalSharePct,
    interestSharePct,
    monthlySchedule,
    yearlySchedule,
  };
}

export type InvestmentMode = "sip" | "stepup" | "lumpsum";

export interface InvestmentInput {
  mode: InvestmentMode;
  amount: number;
  annualStepUpPct?: number;
  expectedAnnualReturn: number;
  years: number;
  adjustForInflation?: boolean;
  inflationRate?: number;
}

export interface InvestmentYearlyRow {
  year: number;
  monthlySip: number;
  yearlyContribution: number;
  cumulativeInvested: number;
  nominalValue: number;
  realValue: number;
  displayValue: number;
  estimatedGain: number;
}

export interface InvestmentResult {
  totalInvested: number;
  nominalMaturity: number;
  nominalWealthGained: number;
  maturityValue: number;
  wealthGained: number;
  investedSharePct: number;
  gainSharePct: number;
  yearlyProjection: InvestmentYearlyRow[];
}

export function calculateInvestmentProjection(input: InvestmentInput): InvestmentResult {
  const amount = Math.max(0, Number.isFinite(input.amount) ? input.amount : 0);
  const annualStepUpPct = Math.max(
    0,
    Number.isFinite(input.annualStepUpPct ?? 0) ? (input.annualStepUpPct ?? 0) : 0
  );
  const expectedAnnualReturn = Math.max(
    0,
    Number.isFinite(input.expectedAnnualReturn) ? input.expectedAnnualReturn : 0
  );
  const years = Math.max(0, Math.round(Number.isFinite(input.years) ? input.years : 0));
  const adjustForInflation = Boolean(input.adjustForInflation);
  const inflationRate = Math.max(
    0,
    Number.isFinite(input.inflationRate ?? 6) ? (input.inflationRate ?? 6) : 6
  );

  if (amount <= 0 || years <= 0) {
    return {
      totalInvested: 0,
      nominalMaturity: 0,
      nominalWealthGained: 0,
      maturityValue: 0,
      wealthGained: 0,
      investedSharePct: 100,
      gainSharePct: 0,
      yearlyProjection: [],
    };
  }

  const monthlyRate = expectedAnnualReturn / 12 / 100;
  const annualReturnFactor = 1 + expectedAnnualReturn / 100;
  const inflationBase = 1 + inflationRate / 100;

  let corpus = input.mode === "lumpsum" ? amount : 0;
  let cumulativeInvested = input.mode === "lumpsum" ? amount : 0;
  const yearlyProjection: InvestmentYearlyRow[] = [];

  for (let y = 1; y <= years; y++) {
    let yearlyContribution = 0;
    let monthlySip = 0;

    if (input.mode === "lumpsum") {
      corpus *= annualReturnFactor;
      yearlyContribution = y === 1 ? amount : 0;
    } else {
      monthlySip =
        input.mode === "stepup" ? amount * Math.pow(1 + annualStepUpPct / 100, y - 1) : amount;
      for (let m = 0; m < 12; m++) {
        corpus = (corpus + monthlySip) * (1 + monthlyRate);
        cumulativeInvested += monthlySip;
        yearlyContribution += monthlySip;
      }
    }

    const nominalValue = round2(corpus);
    const realValue = round2(corpus / Math.pow(inflationBase, y));
    const displayValue = adjustForInflation ? realValue : nominalValue;
    const roundedInvested = round2(cumulativeInvested);

    yearlyProjection.push({
      year: y,
      monthlySip: round2(monthlySip),
      yearlyContribution: round2(yearlyContribution),
      cumulativeInvested: roundedInvested,
      nominalValue,
      realValue,
      displayValue,
      estimatedGain: round2(displayValue - roundedInvested),
    });
  }

  const last = yearlyProjection[yearlyProjection.length - 1];
  const totalInvested = last.cumulativeInvested;
  const nominalMaturity = last.nominalValue;
  const nominalWealthGained = round2(nominalMaturity - totalInvested);
  const maturityValue = last.displayValue;
  const wealthGained = round2(maturityValue - totalInvested);

  const positiveGain = Math.max(0, wealthGained);
  const splitDenom = totalInvested + positiveGain;
  const investedSharePct = splitDenom > 0 ? round2((totalInvested / splitDenom) * 100) : 100;
  const gainSharePct = splitDenom > 0 ? round2(100 - investedSharePct) : 0;

  return {
    totalInvested,
    nominalMaturity,
    nominalWealthGained,
    maturityValue,
    wealthGained,
    investedSharePct,
    gainSharePct,
    yearlyProjection,
  };
}

function simulateMonthlyAnnuity(monthlyCash: number, annualRate: number, months: number): number {
  if (monthlyCash <= 0 || months <= 0) return 0;
  const monthlyRate = annualRate / 12 / 100;
  let corpus = 0;
  for (let m = 0; m < months; m++) {
    corpus = (corpus + monthlyCash) * (1 + monthlyRate);
  }
  return corpus;
}

export interface SwpInput {
  initialCorpus: number;
  monthlyWithdrawal: number;
  expectedAnnualReturn: number;
  years: number;
}

export interface SwpYearlyRow {
  year: number;
  openingBalance: number;
  totalWithdrawn: number;
  interestEarned: number;
  closingBalance: number;
}

export interface SwpResult {
  monthsSustainable: number;
  isPerpetual: boolean;
  totalWithdrawn: number;
  finalRemainingCorpus: number;
  totalInterestEarned: number;
  yearlySchedule: SwpYearlyRow[];
}

const SWP_MAX_SUSTAINABILITY_MONTHS = 1200;

export function calculateSwpProjection(input: SwpInput): SwpResult {
  const initialCorpus = Math.max(0, Number.isFinite(input.initialCorpus) ? input.initialCorpus : 0);
  const monthlyWithdrawal = Math.max(
    0,
    Number.isFinite(input.monthlyWithdrawal) ? input.monthlyWithdrawal : 0
  );
  const expectedAnnualReturn = Math.max(
    0,
    Number.isFinite(input.expectedAnnualReturn) ? input.expectedAnnualReturn : 0
  );
  const years = Math.max(0, Math.round(Number.isFinite(input.years) ? input.years : 0));

  if (initialCorpus <= 0 || years <= 0) {
    return {
      monthsSustainable: 0,
      isPerpetual: false,
      totalWithdrawn: 0,
      finalRemainingCorpus: 0,
      totalInterestEarned: 0,
      yearlySchedule: [],
    };
  }

  const horizonMonths = years * 12;
  const monthlyRate = expectedAnnualReturn / 12 / 100;
  const maxSimMonths = Math.max(horizonMonths, SWP_MAX_SUSTAINABILITY_MONTHS);

  let balance = initialCorpus;
  let totalWithdrawn = 0;
  let totalInterestEarned = 0;
  let finalRemainingCorpus = initialCorpus;
  let monthsSustainable = 0;
  let depleted = false;
  const yearlyMap = new Map<number, SwpYearlyRow>();

  for (let m = 1; m <= maxSimMonths; m++) {
    if (balance <= 0.005) {
      balance = 0;
      depleted = true;
      if (m <= horizonMonths) {
        finalRemainingCorpus = 0;
      }
      break;
    }

    const interest = balance * monthlyRate;
    const afterReturn = balance + interest;
    const withdrawal = Math.min(afterReturn, monthlyWithdrawal);
    const closing = Math.max(0, afterReturn - withdrawal);

    if (monthlyWithdrawal === 0 || withdrawal >= monthlyWithdrawal - 0.01) {
      monthsSustainable += 1;
    }

    if (m <= horizonMonths) {
      totalWithdrawn += withdrawal;
      totalInterestEarned += interest;
      finalRemainingCorpus = closing;

      const year = Math.ceil(m / 12);
      const existing = yearlyMap.get(year);
      if (!existing) {
        yearlyMap.set(year, {
          year,
          openingBalance: round2(balance),
          totalWithdrawn: withdrawal,
          interestEarned: interest,
          closingBalance: round2(closing),
        });
      } else {
        existing.totalWithdrawn += withdrawal;
        existing.interestEarned += interest;
        existing.closingBalance = round2(closing);
      }
    }

    balance = closing;
    if (balance <= 0.005) {
      balance = 0;
      depleted = true;
      if (m <= horizonMonths) {
        finalRemainingCorpus = 0;
      }
      break;
    }
  }

  const isPerpetual = !depleted && monthsSustainable >= SWP_MAX_SUSTAINABILITY_MONTHS;
  const yearlySchedule = Array.from(yearlyMap.values()).map((row) => ({
    ...row,
    totalWithdrawn: round2(row.totalWithdrawn),
    interestEarned: round2(row.interestEarned),
  }));

  return {
    monthsSustainable,
    isPerpetual,
    totalWithdrawn: round2(totalWithdrawn),
    finalRemainingCorpus: round2(finalRemainingCorpus),
    totalInterestEarned: round2(totalInterestEarned),
    yearlySchedule,
  };
}

export interface PrepayVsInvestInput {
  extraMonthlyCash: number;
  horizonMonths: number;
  loanInterestRate: number;
  expectedInvestmentReturn: number;
}

export interface PrepayVsInvestResult {
  totalCashDeployed: number;
  debtInterestSaved: number;
  debtEffectiveValue: number;
  investmentMaturity: number;
  investmentNetGain: number;
  advantageSide: "invest" | "prepay" | "tie";
  netDifference: number;
}

export function calculatePrepayVsInvest(input: PrepayVsInvestInput): PrepayVsInvestResult {
  const extraMonthlyCash = Math.max(
    0,
    Number.isFinite(input.extraMonthlyCash) ? input.extraMonthlyCash : 0
  );
  const horizonMonths = Math.max(
    0,
    Math.round(Number.isFinite(input.horizonMonths) ? input.horizonMonths : 0)
  );
  const loanInterestRate = Math.max(
    0,
    Number.isFinite(input.loanInterestRate) ? input.loanInterestRate : 0
  );
  const expectedInvestmentReturn = Math.max(
    0,
    Number.isFinite(input.expectedInvestmentReturn) ? input.expectedInvestmentReturn : 0
  );

  if (extraMonthlyCash <= 0 || horizonMonths <= 0) {
    return {
      totalCashDeployed: 0,
      debtInterestSaved: 0,
      debtEffectiveValue: 0,
      investmentMaturity: 0,
      investmentNetGain: 0,
      advantageSide: "tie",
      netDifference: 0,
    };
  }

  const totalCashDeployed = round2(extraMonthlyCash * horizonMonths);
  const debtEffectiveValue = round2(
    simulateMonthlyAnnuity(extraMonthlyCash, loanInterestRate, horizonMonths)
  );
  const debtInterestSaved = round2(Math.max(0, debtEffectiveValue - totalCashDeployed));

  const investmentMaturity = round2(
    simulateMonthlyAnnuity(extraMonthlyCash, expectedInvestmentReturn, horizonMonths)
  );
  const investmentNetGain = round2(Math.max(0, investmentMaturity - totalCashDeployed));

  const diff = round2(investmentNetGain - debtInterestSaved);
  const advantageSide = Math.abs(diff) < 1 ? "tie" : diff > 0 ? "invest" : "prepay";

  return {
    totalCashDeployed,
    debtInterestSaved,
    debtEffectiveValue,
    investmentMaturity,
    investmentNetGain,
    advantageSide,
    netDifference: Math.abs(diff),
  };
}

export interface GoalPlannerInput {
  targetAmount: number;
  years: number;
  expectedAnnualReturn: number;
}

export interface GoalPlannerResult {
  targetAmount: number;
  requiredMonthlySip: number;
  requiredLumpsum: number;
  totalSipInvested: number;
  sipWealthGained: number;
  lumpsumWealthGained: number;
}

export function calculateGoalPlanner(input: GoalPlannerInput): GoalPlannerResult {
  const targetAmount = Math.max(0, Number.isFinite(input.targetAmount) ? input.targetAmount : 0);
  const years = Math.max(0, Math.round(Number.isFinite(input.years) ? input.years : 0));
  const expectedAnnualReturn = Math.max(
    0,
    Number.isFinite(input.expectedAnnualReturn) ? input.expectedAnnualReturn : 0
  );

  if (targetAmount <= 0 || years <= 0) {
    return {
      targetAmount: 0,
      requiredMonthlySip: 0,
      requiredLumpsum: 0,
      totalSipInvested: 0,
      sipWealthGained: 0,
      lumpsumWealthGained: 0,
    };
  }

  const months = years * 12;
  const monthlyRate = expectedAnnualReturn / 12 / 100;
  const annualFactor = Math.pow(1 + expectedAnnualReturn / 100, years);

  const requiredLumpsum = round2(annualFactor > 0 ? targetAmount / annualFactor : targetAmount);

  let requiredMonthlySip = 0;
  if (monthlyRate === 0) {
    requiredMonthlySip = targetAmount / months;
  } else {
    const annuityFactor = ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
    requiredMonthlySip = annuityFactor > 0 ? targetAmount / annuityFactor : 0;
  }

  const roundedSip = round2(requiredMonthlySip);
  const totalSipInvested = round2(roundedSip * months);
  const sipWealthGained = round2(Math.max(0, targetAmount - totalSipInvested));
  const lumpsumWealthGained = round2(Math.max(0, targetAmount - requiredLumpsum));

  return {
    targetAmount: round2(targetAmount),
    requiredMonthlySip: roundedSip,
    requiredLumpsum,
    totalSipInvested,
    sipWealthGained,
    lumpsumWealthGained,
  };
}

export interface LoanProfileTradeoffInput {
  principal: number;
  annualRate: number;
  tenureMonths: number;
  parkedPoolAmount?: number;
  expectedParkReturnPct?: number;
  customPrepayments?: CustomPrepaymentRule[];
}

export interface LoanBalanceYearPoint {
  year: number;
  baselineBalance: number;
  customPrepayBalance: number;
  poolPrepayBalance: number;
}

export interface LoanProfileTradeoffResult {
  baseline: EmiResult;
  customPrepay: EmiResult;
  poolPrepay: EmiResult;
  parkedPoolFutureValue: number;
  parkedPoolGain: number;
  poolTradeoffWinner: "park" | "prepay" | "tie";
  poolTradeoffDelta: number;
  yearlyBalanceComparison: LoanBalanceYearPoint[];
}

export function calculateLoanProfileTradeoff(
  input: LoanProfileTradeoffInput
): LoanProfileTradeoffResult {
  const principal = Math.max(0, Number.isFinite(input.principal) ? input.principal : 0);
  const annualRate = Math.max(0, Number.isFinite(input.annualRate) ? input.annualRate : 0);
  const tenureMonths = Math.max(0, Math.round(Number.isFinite(input.tenureMonths) ? input.tenureMonths : 0));
  const parkedPoolAmount = Math.max(
    0,
    Number.isFinite(input.parkedPoolAmount ?? 0) ? (input.parkedPoolAmount ?? 0) : 0
  );
  const expectedParkReturnPct = Math.max(
    0,
    Number.isFinite(input.expectedParkReturnPct ?? 0) ? (input.expectedParkReturnPct ?? 0) : 0
  );

  const baseline = calculateEmiSchedule({ principal, annualRate, tenureMonths });
  const customPrepay = calculateEmiSchedule({
    principal,
    annualRate,
    tenureMonths,
    customPrepayments: input.customPrepayments,
  });
  const poolPrepay = calculateEmiSchedule({
    principal,
    annualRate,
    tenureMonths,
    customPrepayments: parkedPoolAmount > 0 ? [{ month: 1, amount: parkedPoolAmount }] : [],
  });

  const horizonYears = baseline.actualMonths / 12;
  const parkedPoolFutureValue =
    parkedPoolAmount > 0 && horizonYears > 0
      ? round2(parkedPoolAmount * Math.pow(1 + expectedParkReturnPct / 100, horizonYears))
      : round2(parkedPoolAmount);
  const parkedPoolGain = round2(Math.max(0, parkedPoolFutureValue - parkedPoolAmount));

  const diff = round2(parkedPoolGain - poolPrepay.interestSaved);
  const poolTradeoffWinner =
    parkedPoolAmount <= 0 || Math.abs(diff) < 1 ? "tie" : diff > 0 ? "park" : "prepay";

  const maxYear = baseline.yearlySchedule.length;
  const baseByYr = new Map(baseline.yearlySchedule.map((r) => [r.year, r.closingBalance]));
  const customByYr = new Map(customPrepay.yearlySchedule.map((r) => [r.year, r.closingBalance]));
  const poolByYr = new Map(poolPrepay.yearlySchedule.map((r) => [r.year, r.closingBalance]));

  const yearlyBalanceComparison: LoanBalanceYearPoint[] = [
    {
      year: 0,
      baselineBalance: round2(principal),
      customPrepayBalance: round2(principal),
      poolPrepayBalance: round2(principal),
    },
  ];
  for (let y = 1; y <= maxYear; y++) {
    yearlyBalanceComparison.push({
      year: y,
      baselineBalance: baseByYr.get(y) ?? 0,
      customPrepayBalance: customByYr.get(y) ?? 0,
      poolPrepayBalance: poolByYr.get(y) ?? 0,
    });
  }

  return {
    baseline,
    customPrepay,
    poolPrepay,
    parkedPoolFutureValue,
    parkedPoolGain,
    poolTradeoffWinner,
    poolTradeoffDelta: Math.abs(diff),
    yearlyBalanceComparison,
  };
}

export type RealValueAssetType = "money" | "gold" | "property" | "car_bike" | "depreciating";

export interface RealValueInput {
  assetType: RealValueAssetType;
  currentValue: number;
  years: number;
  inflationRate: number;
  annualRate: number;
}

export interface RealValueYearlyRow {
  year: number;
  nominalValue: number;
  realValue: number;
  purchasingPowerPct: number;
}

export interface RealValueResult {
  effectiveNominalRatePct: number;
  finalNominalValue: number;
  finalRealValue: number;
  realDelta: number;
  realPurchasingPowerPct: number;
  yearlyProjection: RealValueYearlyRow[];
}

export function calculateRealValueProjection(input: RealValueInput): RealValueResult {
  const currentValue = Math.max(0, Number.isFinite(input.currentValue) ? input.currentValue : 0);
  const years = Math.max(0, Math.round(Number.isFinite(input.years) ? input.years : 0));
  const inflationRate = Math.max(
    0,
    Number.isFinite(input.inflationRate) ? input.inflationRate : 0
  );
  const absRate = Math.max(0, Number.isFinite(input.annualRate) ? input.annualRate : 0);

  let effectiveNominalRatePct = 0;
  if (input.assetType === "gold" || input.assetType === "property") {
    effectiveNominalRatePct = absRate;
  } else if (input.assetType === "car_bike" || input.assetType === "depreciating") {
    effectiveNominalRatePct = -Math.min(100, absRate);
  }

  if (currentValue <= 0 || years <= 0) {
    return {
      effectiveNominalRatePct,
      finalNominalValue: 0,
      finalRealValue: 0,
      realDelta: 0,
      realPurchasingPowerPct: 0,
      yearlyProjection: [],
    };
  }

  const nominalFactor = Math.max(0, 1 + effectiveNominalRatePct / 100);
  const inflationFactor = 1 + inflationRate / 100;
  const yearlyProjection: RealValueYearlyRow[] = [];

  for (let y = 1; y <= years; y++) {
    const nominalValue = round2(currentValue * Math.pow(nominalFactor, y));
    const realValue = round2(nominalValue / Math.pow(inflationFactor, y));
    const purchasingPowerPct = currentValue > 0 ? round2((realValue / currentValue) * 100) : 0;
    yearlyProjection.push({
      year: y,
      nominalValue,
      realValue,
      purchasingPowerPct,
    });
  }

  const last = yearlyProjection[yearlyProjection.length - 1];
  return {
    effectiveNominalRatePct: round2(effectiveNominalRatePct),
    finalNominalValue: last.nominalValue,
    finalRealValue: last.realValue,
    realDelta: round2(last.realValue - currentValue),
    realPurchasingPowerPct: last.purchasingPowerPct,
    yearlyProjection,
  };
}
