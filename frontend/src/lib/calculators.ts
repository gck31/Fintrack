export interface EmiInput {
  principal: number;
  annualRate: number;
  tenureMonths: number;
  monthlyPrepayment?: number;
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
  baselineTotalInterest: number;
  interestSaved: number;
  actualMonths: number;
  monthsSaved: number;
  principalSharePct: number;
  interestSharePct: number;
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

  if (principal <= 0 || tenureMonths <= 0) {
    return {
      monthlyEmi: 0,
      totalInterest: 0,
      totalPayable: 0,
      baselineTotalInterest: 0,
      interestSaved: 0,
      actualMonths: 0,
      monthsSaved: 0,
      principalSharePct: 100,
      interestSharePct: 0,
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
  let actualMonths = 0;
  const yearlyMap = new Map<number, EmiYearlyRow>();

  const maxMonths = tenureMonths + 12;
  while (balance > 0.005 && actualMonths < maxMonths) {
    actualMonths += 1;
    const year = Math.ceil(actualMonths / 12);
    const interest = balance * monthlyRate;
    const scheduledPrincipal = Math.min(balance, Math.max(0, monthlyEmi - interest));
    const afterScheduled = Math.max(0, balance - scheduledPrincipal);
    const prepay = Math.min(afterScheduled, monthlyPrepayment);
    const closingBalance = Math.max(0, afterScheduled - prepay);

    totalInterest += interest;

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

  const roundedInterest = round2(totalInterest);
  const totalPayable = round2(principal + roundedInterest);
  const monthsSaved = monthlyPrepayment > 0 ? Math.max(0, tenureMonths - actualMonths) : 0;
  const interestSaved = monthlyPrepayment > 0 ? Math.max(0, round2(baselineTotalInterest - roundedInterest)) : 0;
  const principalSharePct = totalPayable > 0 ? round2((principal / totalPayable) * 100) : 100;
  const interestSharePct = totalPayable > 0 ? round2(100 - principalSharePct) : 0;

  return {
    monthlyEmi: round2(monthlyEmi),
    totalInterest: roundedInterest,
    totalPayable,
    baselineTotalInterest: round2(baselineTotalInterest),
    interestSaved,
    actualMonths,
    monthsSaved,
    principalSharePct,
    interestSharePct,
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
