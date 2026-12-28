import type {
  CompanyRecord,
  DCFInputs,
  DiscountVerdict,
  FXRateEntry,
  PeriodFinancials,
  ProductRecord,
  SimulatorConfig,
  TradeLaneRecord,
} from '../types/finance.ts';
import { getInrPerUnit } from './formatters.ts';

// ---------------------------------------------------------------------------
// 1. Company Financial Ratio Helpers
// ---------------------------------------------------------------------------

export interface CompanyDerivedMetrics {
  latestPeriod: PeriodFinancials;
  previousPeriod: PeriodFinancials | null;
  revenueGrowthPct: number;
  ebitdaMarginPct: number;
  ebitMarginPct: number;
  netProfitMarginPct: number;
  fcfMarginPct: number;
  netDebt: number;
  debtToFcf: number | null;
  debtToEbitda: number | null;
  fcfConversionPct: number;
}

export function computeCompanyMetrics(
  company: CompanyRecord,
  selectedFY?: string
): CompanyDerivedMetrics {
  const annuals = company.annual;
  let idx = annuals.length - 1;
  if (selectedFY && selectedFY !== 'All') {
    const found = annuals.findIndex((p) => p.period === selectedFY);
    if (found >= 0) idx = found;
  }
  const latest = annuals[idx] ?? annuals[annuals.length - 1];
  const prev = idx > 0 ? annuals[idx - 1] : null;

  const revenueGrowthPct =
    prev && prev.revenue > 0
      ? ((latest.revenue - prev.revenue) / prev.revenue) * 100
      : 0;
  const ebitdaMarginPct =
    latest.revenue > 0 ? (latest.ebitda / latest.revenue) * 100 : 0;
  const ebitMarginPct =
    latest.revenue > 0 ? (latest.ebit / latest.revenue) * 100 : 0;
  const netProfitMarginPct =
    latest.revenue > 0 ? (latest.netProfit / latest.revenue) * 100 : 0;
  const fcfMarginPct =
    latest.revenue > 0 ? (latest.freeCashFlow / latest.revenue) * 100 : 0;
  const netDebt = latest.totalDebt - latest.cashAndEquivalents;
  const debtToFcf =
    latest.freeCashFlow > 0 ? latest.totalDebt / latest.freeCashFlow : null;
  const debtToEbitda =
    latest.ebitda > 0 ? latest.totalDebt / latest.ebitda : null;
  const fcfConversionPct =
    latest.ebitda > 0 ? (latest.freeCashFlow / latest.ebitda) * 100 : 0;

  return {
    latestPeriod: latest,
    previousPeriod: prev,
    revenueGrowthPct,
    ebitdaMarginPct,
    ebitMarginPct,
    netProfitMarginPct,
    fcfMarginPct,
    netDebt,
    debtToFcf,
    debtToEbitda,
    fcfConversionPct,
  };
}

// ---------------------------------------------------------------------------
// 2. DCF Valuation Engine
// ---------------------------------------------------------------------------

export interface DCFProjectionRow {
  year: number;
  label: string;
  revenueGrowthPct: number;
  revenue: number;
  ebit: number;
  taxExpense: number;
  nopat: number;
  depreciation: number;
  capex: number;
  changeInWorkingCapital: number;
  fcff: number;
  discountFactor: number;
  presentValueFcff: number;
}

export interface DCFSensitivityCell {
  wacc: number;
  terminalGrowth: number;
  valid: boolean;
  intrinsicValuePerShare: number | null;
  enterpriseValueCr: number | null;
  upsidePct: number | null;
}

export interface DCFResult {
  isValid: boolean;
  validationErrors: string[];
  costOfEquity: number; // %
  afterTaxCostOfDebt: number; // %
  wacc: number; // %
  terminalGrowthRate: number; // %
  projections: DCFProjectionRow[];
  sumPvFcff: number;
  terminalValue: number;
  pvTerminalValue: number;
  terminalValueSharePct: number;
  enterpriseValue: number;
  totalDebt: number;
  cashAndEquivalents: number;
  equityValue: number;
  sharesOutstandingCr: number;
  intrinsicValuePerShare: number;
  referenceSharePrice: number;
  upsideDownsidePct: number;
  impliedEvToEbitda: number;
  valuationVerdict: 'Undervalued' | 'Fairly Valued' | 'Overvalued' | 'Invalid';
  sensitivityWaccAxis: number[];
  sensitivityGrowthAxis: number[];
  sensitivityMatrix: DCFSensitivityCell[][];
}

export function computeWacc(inputs: DCFInputs): {
  costOfEquity: number;
  afterTaxCostOfDebt: number;
  wacc: number;
} {
  const taxDec = inputs.taxRate / 100;
  const costOfEquity =
    inputs.riskFreeRate + inputs.beta * inputs.equityRiskPremium;
  const afterTaxCostOfDebt = inputs.costOfDebt * (1 - taxDec);

  if (inputs.waccMode === 'direct') {
    return {
      costOfEquity,
      afterTaxCostOfDebt,
      wacc: inputs.directWacc,
    };
  }

  const totalWeight = inputs.equityWeight + inputs.debtWeight;
  const eShare = totalWeight > 0 ? inputs.equityWeight / totalWeight : 1;
  const dShare = totalWeight > 0 ? inputs.debtWeight / totalWeight : 0;
  const wacc = eShare * costOfEquity + dShare * afterTaxCostOfDebt;

  return { costOfEquity, afterTaxCostOfDebt, wacc };
}

function evaluateSingleDcf(
  company: CompanyRecord,
  inputs: DCFInputs,
  waccPct: number,
  terminalGrowthPct: number
): {
  projections: DCFProjectionRow[];
  sumPvFcff: number;
  terminalValue: number;
  pvTerminalValue: number;
  enterpriseValue: number;
  equityValue: number;
  intrinsicValuePerShare: number;
} | null {
  if (waccPct <= terminalGrowthPct || waccPct <= 0) {
    return null;
  }

  const latest = company.annual[company.annual.length - 1];
  const years = Math.max(3, Math.min(10, Math.round(inputs.forecastYears)));
  const taxDec = inputs.taxRate / 100;
  const ebitMarginDec = inputs.ebitMargin / 100;
  const depDec = inputs.depreciationPct / 100;
  const capexDec = inputs.capexPct / 100;
  const wcDec = inputs.workingCapitalPctOfDeltaRev / 100;
  const waccDec = waccPct / 100;
  const gDec = terminalGrowthPct / 100;

  let prevRev = latest.revenue;
  const projections: DCFProjectionRow[] = [];
  let sumPvFcff = 0;

  const baseYearMatch = latest.period.match(/(\d{2})$/);
  const baseYearNum = baseYearMatch ? 2000 + Number(baseYearMatch[1]) : 2026;

  for (let i = 0; i < years; i++) {
    const growthPct =
      inputs.revenueGrowthRates[i] ??
      inputs.revenueGrowthRates[inputs.revenueGrowthRates.length - 1] ??
      8;
    const revenue = prevRev * (1 + growthPct / 100);
    const deltaRev = revenue - prevRev;
    const ebit = revenue * ebitMarginDec;
    const taxExpense = ebit > 0 ? ebit * taxDec : 0;
    const nopat = ebit - taxExpense;
    const depreciation = revenue * depDec;
    const capex = revenue * capexDec;
    const changeInWorkingCapital = deltaRev * wcDec;
    const fcff = nopat + depreciation - capex - changeInWorkingCapital;
    const discountFactor = 1 / Math.pow(1 + waccDec, i + 1);
    const presentValueFcff = fcff * discountFactor;

    sumPvFcff += presentValueFcff;
    projections.push({
      year: i + 1,
      label: `FY${String((baseYearNum + i + 1) % 100).padStart(2, '0')}E`,
      revenueGrowthPct: growthPct,
      revenue,
      ebit,
      taxExpense,
      nopat,
      depreciation,
      capex,
      changeInWorkingCapital,
      fcff,
      discountFactor,
      presentValueFcff,
    });

    prevRev = revenue;
  }

  const finalFcff = projections[projections.length - 1].fcff;
  const terminalValue = (finalFcff * (1 + gDec)) / (waccDec - gDec);
  const pvTerminalValue = terminalValue / Math.pow(1 + waccDec, years);
  const enterpriseValue = sumPvFcff + pvTerminalValue;
  const equityValue =
    enterpriseValue - latest.totalDebt + latest.cashAndEquivalents;
  const intrinsicValuePerShare =
    company.sharesOutstandingCr > 0
      ? equityValue / company.sharesOutstandingCr
      : 0;

  return {
    projections,
    sumPvFcff,
    terminalValue,
    pvTerminalValue,
    enterpriseValue,
    equityValue,
    intrinsicValuePerShare,
  };
}

export function computeDCF(
  company: CompanyRecord,
  inputs: DCFInputs
): DCFResult {
  const latest = company.annual[company.annual.length - 1];
  const { costOfEquity, afterTaxCostOfDebt, wacc } = computeWacc(inputs);
  const validationErrors: string[] = [];

  if (wacc <= 0) {
    validationErrors.push('WACC must be strictly greater than 0%.');
  }
  if (inputs.terminalGrowthRate >= wacc) {
    validationErrors.push(
      `Terminal growth rate (${inputs.terminalGrowthRate.toFixed(2)}%) cannot equal or exceed WACC (${wacc.toFixed(2)}%). Terminal Value formula requires g < WACC to avoid infinite or negative valuation.`
    );
  }
  if (inputs.taxRate < 0 || inputs.taxRate >= 100) {
    validationErrors.push('Effective tax rate must be between 0% and 99.9%.');
  }
  if (inputs.forecastYears < 3 || inputs.forecastYears > 10) {
    validationErrors.push('Forecast period must be between 3 and 10 years.');
  }

  const waccSteps = [-1.5, -0.75, 0, 0.75, 1.5];
  const growthSteps = [-1.0, -0.5, 0, 0.5, 1.0];
  const sensitivityWaccAxis = waccSteps.map((s) =>
    Number((Math.max(1, wacc + s)).toFixed(2))
  );
  const sensitivityGrowthAxis = growthSteps.map((s) =>
    Number((inputs.terminalGrowthRate + s).toFixed(2))
  );

  const sensitivityMatrix: DCFSensitivityCell[][] = sensitivityWaccAxis.map(
    (w) =>
      sensitivityGrowthAxis.map((g) => {
        if (g >= w || w <= 0) {
          return {
            wacc: w,
            terminalGrowth: g,
            valid: false,
            intrinsicValuePerShare: null,
            enterpriseValueCr: null,
            upsidePct: null,
          };
        }
        const run = evaluateSingleDcf(company, inputs, w, g);
        if (!run) {
          return {
            wacc: w,
            terminalGrowth: g,
            valid: false,
            intrinsicValuePerShare: null,
            enterpriseValueCr: null,
            upsidePct: null,
          };
        }
        const upsidePct =
          company.referenceSharePrice > 0
            ? ((run.intrinsicValuePerShare - company.referenceSharePrice) /
                company.referenceSharePrice) *
              100
            : 0;
        return {
          wacc: w,
          terminalGrowth: g,
          valid: true,
          intrinsicValuePerShare: run.intrinsicValuePerShare,
          enterpriseValueCr: run.enterpriseValue,
          upsidePct,
        };
      })
  );

  const core =
    validationErrors.length === 0
      ? evaluateSingleDcf(company, inputs, wacc, inputs.terminalGrowthRate)
      : null;

  if (!core) {
    // Provide projection preview even when terminal value is invalid
    const safeYears = Math.max(3, Math.min(10, Math.round(inputs.forecastYears)));
    let prevRev = latest.revenue;
    const taxDec = Math.max(0, Math.min(0.99, inputs.taxRate / 100));
    const fallbackProjections: DCFProjectionRow[] = [];
    for (let i = 0; i < safeYears; i++) {
      const gr = inputs.revenueGrowthRates[i] ?? 8;
      const rev = prevRev * (1 + gr / 100);
      const ebit = rev * (inputs.ebitMargin / 100);
      const tax = ebit > 0 ? ebit * taxDec : 0;
      const nopat = ebit - tax;
      const dep = rev * (inputs.depreciationPct / 100);
      const cap = rev * (inputs.capexPct / 100);
      const dwc = (rev - prevRev) * (inputs.workingCapitalPctOfDeltaRev / 100);
      const fcff = nopat + dep - cap - dwc;
      fallbackProjections.push({
        year: i + 1,
        label: `Y+${i + 1}`,
        revenueGrowthPct: gr,
        revenue: rev,
        ebit,
        taxExpense: tax,
        nopat,
        depreciation: dep,
        capex: cap,
        changeInWorkingCapital: dwc,
        fcff,
        discountFactor: 0,
        presentValueFcff: 0,
      });
      prevRev = rev;
    }

    return {
      isValid: false,
      validationErrors,
      costOfEquity,
      afterTaxCostOfDebt,
      wacc,
      terminalGrowthRate: inputs.terminalGrowthRate,
      projections: fallbackProjections,
      sumPvFcff: 0,
      terminalValue: 0,
      pvTerminalValue: 0,
      terminalValueSharePct: 0,
      enterpriseValue: 0,
      totalDebt: latest.totalDebt,
      cashAndEquivalents: latest.cashAndEquivalents,
      equityValue: 0,
      sharesOutstandingCr: company.sharesOutstandingCr,
      intrinsicValuePerShare: 0,
      referenceSharePrice: company.referenceSharePrice,
      upsideDownsidePct: 0,
      impliedEvToEbitda: 0,
      valuationVerdict: 'Invalid',
      sensitivityWaccAxis,
      sensitivityGrowthAxis,
      sensitivityMatrix,
    };
  }

  const upsideDownsidePct =
    company.referenceSharePrice > 0
      ? ((core.intrinsicValuePerShare - company.referenceSharePrice) /
          company.referenceSharePrice) *
        100
      : 0;
  const terminalValueSharePct =
    core.enterpriseValue !== 0
      ? (core.pvTerminalValue / core.enterpriseValue) * 100
      : 0;
  const impliedEvToEbitda =
    latest.ebitda > 0 ? core.enterpriseValue / latest.ebitda : 0;

  let valuationVerdict: DCFResult['valuationVerdict'] = 'Fairly Valued';
  if (upsideDownsidePct >= 10) valuationVerdict = 'Undervalued';
  else if (upsideDownsidePct <= -10) valuationVerdict = 'Overvalued';

  return {
    isValid: true,
    validationErrors: [],
    costOfEquity,
    afterTaxCostOfDebt,
    wacc,
    terminalGrowthRate: inputs.terminalGrowthRate,
    projections: core.projections,
    sumPvFcff: core.sumPvFcff,
    terminalValue: core.terminalValue,
    pvTerminalValue: core.pvTerminalValue,
    terminalValueSharePct,
    enterpriseValue: core.enterpriseValue,
    totalDebt: latest.totalDebt,
    cashAndEquivalents: latest.cashAndEquivalents,
    equityValue: core.equityValue,
    sharesOutstandingCr: company.sharesOutstandingCr,
    intrinsicValuePerShare: core.intrinsicValuePerShare,
    referenceSharePrice: company.referenceSharePrice,
    upsideDownsidePct,
    impliedEvToEbitda,
    valuationVerdict,
    sensitivityWaccAxis,
    sensitivityGrowthAxis,
    sensitivityMatrix,
  };
}

// ---------------------------------------------------------------------------
// 3. Product Discount Profitability Engine
// ---------------------------------------------------------------------------

export interface ProductDiscountAnalysis {
  importDutyAmount: number;
  variableCostPerUnit: number;
  totalRelevantCostPerUnit: number;
  originalNetRevenuePerUnit: number; // ex-GST
  discountedSellingPrice: number; // gross list after discount
  discountedNetRevenuePerUnit: number; // ex-GST after discount
  contributionBeforeDiscount: number; // per unit
  contributionAfterDiscount: number; // per unit
  contributionMarginBeforePct: number;
  contributionMarginAfterPct: number;
  profitBeforeDiscountPerUnit: number;
  profitAfterDiscountPerUnit: number;
  totalProfitBeforeDiscount: number;
  totalProfitAfterDiscount: number;
  profitReductionAmount: number;
  profitReductionPct: number;
  breakEvenSellingPriceExGst: number;
  breakEvenSellingPriceGross: number;
  minProfitableSellingPriceGross: number; // covers all costs + 5% net safety buffer
  maxSafeDiscountPct: number; // max discount where profit >= 0
  additionalUnitsRequired: number | null; // to preserve original total contribution
  additionalVolumePctRequired: number | null;
  volumeRecoveryFeasible: boolean;
  verdict: DiscountVerdict;
  verdictLabel: string;
  verdictReason: string;
  isCommerciallyBeneficial: boolean;
}

export function computeProductDiscount(
  product: ProductRecord,
  overrideDiscountPct?: number
): ProductDiscountAnalysis {
  const discountPct = Math.max(
    0,
    Math.min(95, overrideDiscountPct ?? product.proposedDiscountPct)
  );
  const gstDivisor = product.priceIncludesGst
    ? 1 + product.gstRatePct / 100
    : 1;

  const importDutyAmount =
    product.manufacturingCost * (product.importDutyPct / 100);

  const variableCostPerUnit =
    product.manufacturingCost +
    product.transportationCost +
    product.packagingCost +
    importDutyAmount +
    product.customsExpense +
    product.warehousingCost +
    product.distributionCost +
    product.marketingCost;

  const totalRelevantCostPerUnit =
    variableCostPerUnit + product.fixedCostAllocatedPerUnit;

  const originalNetRevenuePerUnit = product.sellingPrice / gstDivisor;
  const discountedSellingPrice = product.sellingPrice * (1 - discountPct / 100);
  const discountedNetRevenuePerUnit = discountedSellingPrice / gstDivisor;

  const contributionBeforeDiscount =
    originalNetRevenuePerUnit - variableCostPerUnit;
  const contributionAfterDiscount =
    discountedNetRevenuePerUnit - variableCostPerUnit;

  const contributionMarginBeforePct =
    originalNetRevenuePerUnit > 0
      ? (contributionBeforeDiscount / originalNetRevenuePerUnit) * 100
      : 0;
  const contributionMarginAfterPct =
    discountedNetRevenuePerUnit > 0
      ? (contributionAfterDiscount / discountedNetRevenuePerUnit) * 100
      : 0;

  const profitBeforeDiscountPerUnit =
    originalNetRevenuePerUnit - totalRelevantCostPerUnit;
  const profitAfterDiscountPerUnit =
    discountedNetRevenuePerUnit - totalRelevantCostPerUnit;

  const totalProfitBeforeDiscount =
    profitBeforeDiscountPerUnit * product.baselineUnits;
  const totalProfitAfterDiscount =
    profitAfterDiscountPerUnit * product.baselineUnits;

  const profitReductionAmount =
    totalProfitBeforeDiscount - totalProfitAfterDiscount;
  const profitReductionPct =
    totalProfitBeforeDiscount > 0
      ? (profitReductionAmount / totalProfitBeforeDiscount) * 100
      : totalProfitAfterDiscount < totalProfitBeforeDiscount
      ? 100
      : 0;

  const breakEvenSellingPriceExGst = totalRelevantCostPerUnit;
  const breakEvenSellingPriceGross = breakEvenSellingPriceExGst * gstDivisor;
  const minProfitableSellingPriceGross =
    (totalRelevantCostPerUnit / 0.95) * gstDivisor;

  const maxSafeDiscountPct =
    originalNetRevenuePerUnit > 0
      ? Math.max(
          0,
          ((originalNetRevenuePerUnit - totalRelevantCostPerUnit) /
            originalNetRevenuePerUnit) *
            100
        )
      : 0;

  const originalTotalContribution =
    contributionBeforeDiscount * product.baselineUnits;
  let additionalUnitsRequired: number | null = null;
  let additionalVolumePctRequired: number | null = null;
  let volumeRecoveryFeasible = true;

  if (contributionBeforeDiscount <= 0) {
    volumeRecoveryFeasible = false;
  } else if (contributionAfterDiscount <= 0) {
    volumeRecoveryFeasible = false;
  } else {
    const newTotalUnitsNeeded =
      originalTotalContribution / contributionAfterDiscount;
    additionalUnitsRequired = Math.max(
      0,
      Math.ceil(newTotalUnitsNeeded - product.baselineUnits)
    );
    additionalVolumePctRequired = Math.max(
      0,
      ((contributionBeforeDiscount / contributionAfterDiscount) - 1) * 100
    );
  }

  let verdict: DiscountVerdict = 'GREEN';
  let verdictLabel = 'Profitable Discount';
  let verdictReason =
    'Unit profit and contribution remain healthy with an achievable volume threshold.';

  if (contributionAfterDiscount <= 0 || profitAfterDiscountPerUnit < 0) {
    verdict = 'RED';
    verdictLabel =
      contributionAfterDiscount <= 0
        ? 'Negative Contribution (Loss)'
        : 'Net Loss After Discount';
    verdictReason =
      contributionAfterDiscount <= 0
        ? 'Discounted net revenue falls below variable cost per unit. Additional sales volume worsens total losses.'
        : 'Discounted net revenue fails to cover total allocated unit costs, generating a net operating loss.';
  } else {
    const netMarginAfterPct =
      discountedNetRevenuePerUnit > 0
        ? (profitAfterDiscountPerUnit / discountedNetRevenuePerUnit) * 100
        : 0;
    if (
      netMarginAfterPct < 8 ||
      (additionalVolumePctRequired !== null && additionalVolumePctRequired > 60)
    ) {
      verdict = 'YELLOW';
      verdictLabel = 'Low-Margin Caution';
      verdictReason = `Compressed net margin (${netMarginAfterPct.toFixed(1)}%) requires ${additionalVolumePctRequired?.toFixed(1) ?? 'high'}% extra unit volume just to maintain baseline contribution.`;
    } else {
      verdict = 'GREEN';
      verdictLabel = 'Profitable Discount';
      verdictReason = `Retains ${netMarginAfterPct.toFixed(1)}% net margin per unit; requires +${additionalVolumePctRequired?.toFixed(1) ?? '0'}% volume to preserve total contribution.`;
    }
  }

  return {
    importDutyAmount,
    variableCostPerUnit,
    totalRelevantCostPerUnit,
    originalNetRevenuePerUnit,
    discountedSellingPrice,
    discountedNetRevenuePerUnit,
    contributionBeforeDiscount,
    contributionAfterDiscount,
    contributionMarginBeforePct,
    contributionMarginAfterPct,
    profitBeforeDiscountPerUnit,
    profitAfterDiscountPerUnit,
    totalProfitBeforeDiscount,
    totalProfitAfterDiscount,
    profitReductionAmount,
    profitReductionPct,
    breakEvenSellingPriceExGst,
    breakEvenSellingPriceGross,
    minProfitableSellingPriceGross,
    maxSafeDiscountPct,
    additionalUnitsRequired,
    additionalVolumePctRequired,
    volumeRecoveryFeasible,
    verdict,
    verdictLabel,
    verdictReason,
    isCommerciallyBeneficial: verdict === 'GREEN',
  };
}

// ---------------------------------------------------------------------------
// 4. Import & Export Landed Cost Engine
// ---------------------------------------------------------------------------

export interface TradeLaneAnalysis {
  baseFxPurchaseToInr: number;
  shockedFxPurchaseToInr: number;
  baseFxExportToInr: number;
  shockedFxExportToInr: number;
  purchaseCostINR: number;
  freightINR: number;
  insuranceINR: number;
  cifValueINR: number;
  customsDutyINR: number;
  applicableTaxINR: number;
  otherImportExpensesINR: number;
  landedCostPerUnitINR: number;
  totalImportExpenditureINR: number;
  distributorCostINR: number;
  domesticNetRealizationINR: number;
  domesticMarginPerUnitINR: number;
  domesticMarginPct: number;
  exportSellingPriceINR: number;
  totalExportRevenueINR: number;
  exportMarginPerUnitINR: number;
  exportMarginPct: number;
  fxMarginImpactDomesticPct: number;
  fxMarginImpactExportPct: number;
}

export function computeTradeLane(
  lane: TradeLaneRecord,
  fxRates: FXRateEntry[],
  fxShockPct = 0
): TradeLaneAnalysis {
  const shockFactor = 1 + fxShockPct / 100;

  const baseFxPurchaseToInr = getInrPerUnit(lane.purchaseCurrency, fxRates);
  const shockedFxPurchaseToInr =
    lane.purchaseCurrency === 'INR' ? 1 : baseFxPurchaseToInr * shockFactor;

  const baseFxExportToInr = getInrPerUnit(lane.exportCurrency, fxRates);
  const shockedFxExportToInr =
    lane.exportCurrency === 'INR' ? 1 : baseFxExportToInr * shockFactor;

  const calc = (pRate: number, eRate: number) => {
    const purchaseCostINR = lane.importPurchasePrice * pRate;
    const freightINR = lane.freightCost * pRate;
    const insuranceINR = lane.insuranceCost * pRate;
    const cifValueINR = purchaseCostINR + freightINR + insuranceINR;
    const customsDutyINR = cifValueINR * (lane.customsDutyPct / 100);
    const applicableTaxINR =
      (cifValueINR + customsDutyINR) * (lane.applicableTaxPct / 100);
    const otherImportExpensesINR = lane.portHandling + lane.warehousingCost;
    // Landed Cost excludes recoverable input tax credits where separated, while displaying tax explicitly
    const landedCostPerUnitINR =
      purchaseCostINR +
      freightINR +
      insuranceINR +
      customsDutyINR +
      otherImportExpensesINR;

    const distributorCostINR =
      lane.domesticSellingPriceINR * (lane.distributorMarginPct / 100);
    const domesticNetRealizationINR =
      lane.domesticSellingPriceINR - distributorCostINR;
    const domesticMarginPerUnitINR =
      domesticNetRealizationINR - landedCostPerUnitINR;
    const domesticMarginPct =
      lane.domesticSellingPriceINR > 0
        ? (domesticMarginPerUnitINR / lane.domesticSellingPriceINR) * 100
        : 0;

    const exportSellingPriceINR = lane.exportSellingPrice * eRate;
    const exportMarginPerUnitINR = exportSellingPriceINR - landedCostPerUnitINR;
    const exportMarginPct =
      exportSellingPriceINR > 0
        ? (exportMarginPerUnitINR / exportSellingPriceINR) * 100
        : 0;

    return {
      purchaseCostINR,
      freightINR,
      insuranceINR,
      cifValueINR,
      customsDutyINR,
      applicableTaxINR,
      otherImportExpensesINR,
      landedCostPerUnitINR,
      distributorCostINR,
      domesticNetRealizationINR,
      domesticMarginPerUnitINR,
      domesticMarginPct,
      exportSellingPriceINR,
      exportMarginPerUnitINR,
      exportMarginPct,
    };
  };

  const base = calc(baseFxPurchaseToInr, baseFxExportToInr);
  const shocked = calc(shockedFxPurchaseToInr, shockedFxExportToInr);

  return {
    baseFxPurchaseToInr,
    shockedFxPurchaseToInr,
    baseFxExportToInr,
    shockedFxExportToInr,
    ...shocked,
    totalImportExpenditureINR:
      shocked.landedCostPerUnitINR * lane.volumeUnits,
    totalExportRevenueINR:
      lane.exportSellingPrice > 0
        ? shocked.exportSellingPriceINR * lane.volumeUnits
        : 0,
    fxMarginImpactDomesticPct: shocked.domesticMarginPct - base.domesticMarginPct,
    fxMarginImpactExportPct: shocked.exportMarginPct - base.exportMarginPct,
  };
}

// ---------------------------------------------------------------------------
// 5. Discount Strategy Simulator Engine
// ---------------------------------------------------------------------------

export interface SimulatorTierResult {
  discountPct: number;
  strategyBucket:
    | 'No Discount'
    | 'Small Discount'
    | 'Moderate Discount'
    | 'Aggressive Discount';
  sellingPriceGross: number;
  netRevenuePerUnit: number;
  contributionPerUnit: number;
  contributionMarginPct: number;
  assumedDemandLiftPct: number;
  projectedUnits: number;
  totalRevenue: number;
  totalContribution: number;
  totalProfit: number;
  requiredVolumeLiftPct: number | null;
  additionalUnitsRequired: number | null;
  profitDeltaVsBase: number;
  verdict: DiscountVerdict;
  isBestContribution: boolean;
  isBestProfit: boolean;
}

export const SIMULATOR_TIERS = [0, 5, 10, 15, 20, 25, 30] as const;

export function computeDiscountSimulator(
  config: SimulatorConfig
): SimulatorTierResult[] {
  const gstDivisor = config.priceIncludesGst ? 1 + config.gstRatePct / 100 : 1;
  const baseNetRev = config.originalPrice / gstDivisor;
  const baseCmPerUnit = baseNetRev - config.variableCostPerUnit;
  const baseTotalContribution = baseCmPerUnit * config.baseUnits;
  const baseTotalProfit = baseTotalContribution - config.fixedCostTotal;

  const bucketOf = (d: number): SimulatorTierResult['strategyBucket'] => {
    if (d === 0) return 'No Discount';
    if (d <= 10) return 'Small Discount';
    if (d <= 20) return 'Moderate Discount';
    return 'Aggressive Discount';
  };

  const rows: SimulatorTierResult[] = SIMULATOR_TIERS.map((d) => {
    const sellingPriceGross = config.originalPrice * (1 - d / 100);
    const netRevenuePerUnit = sellingPriceGross / gstDivisor;
    const contributionPerUnit = netRevenuePerUnit - config.variableCostPerUnit;
    const contributionMarginPct =
      netRevenuePerUnit > 0
        ? (contributionPerUnit / netRevenuePerUnit) * 100
        : 0;

    const assumedDemandLiftPct =
      d === 0
        ? 0
        : config.elasticityMode === 'elasticity'
        ? Number((d * config.priceElasticity).toFixed(1))
        : config.demandLiftByDiscount[d] ?? 0;

    const projectedUnits = Math.round(
      config.baseUnits * (1 + assumedDemandLiftPct / 100)
    );
    const totalRevenue = netRevenuePerUnit * projectedUnits;
    const totalContribution = contributionPerUnit * projectedUnits;
    const totalProfit = totalContribution - config.fixedCostTotal;

    const requiredVolumeLiftPct =
      baseCmPerUnit > 0 && contributionPerUnit > 0
        ? ((baseCmPerUnit / contributionPerUnit) - 1) * 100
        : null;
    const additionalUnitsRequired =
      requiredVolumeLiftPct !== null
        ? Math.ceil(config.baseUnits * (requiredVolumeLiftPct / 100))
        : null;

    let verdict: DiscountVerdict = 'GREEN';
    if (contributionPerUnit <= 0 || totalProfit < 0) {
      verdict = 'RED';
    } else if (
      totalContribution < baseTotalContribution * 0.98 ||
      (requiredVolumeLiftPct !== null && requiredVolumeLiftPct > 50)
    ) {
      verdict = 'YELLOW';
    }

    return {
      discountPct: d,
      strategyBucket: bucketOf(d),
      sellingPriceGross,
      netRevenuePerUnit,
      contributionPerUnit,
      contributionMarginPct,
      assumedDemandLiftPct,
      projectedUnits,
      totalRevenue,
      totalContribution,
      totalProfit,
      requiredVolumeLiftPct,
      additionalUnitsRequired,
      profitDeltaVsBase: totalProfit - baseTotalProfit,
      verdict,
      isBestContribution: false,
      isBestProfit: false,
    };
  });

  let maxContrib = -Infinity;
  let maxProfit = -Infinity;
  for (const r of rows) {
    if (r.totalContribution > maxContrib) maxContrib = r.totalContribution;
    if (r.totalProfit > maxProfit) maxProfit = r.totalProfit;
  }

  for (const r of rows) {
    if (r.totalContribution === maxContrib) r.isBestContribution = true;
    if (r.totalProfit === maxProfit) r.isBestProfit = true;
  }

  return rows;
}
