import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CompanyRecord,
  CurrencyCode,
  DCFInputs,
  FXRateEntry,
  ProductRecord,
  TradeLaneRecord,
} from '../types/finance.ts';
import {
  computeCompanyMetrics,
  computeDCF,
  computeProductDiscount,
  computeTradeLane,
} from '../engine/calculations.ts';
import {
  formatCorporateAmount,
  formatPercent,
  formatUnitMoney,
} from '../engine/formatters.ts';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// CSV & Excel Exports
// ---------------------------------------------------------------------------

export function exportCompaniesToExcel(
  companies: CompanyRecord[],
  displayCurrency: CurrencyCode,
  fxRates: FXRateEntry[],
  format: 'xlsx' | 'csv' = 'xlsx'
) {
  const rows = companies.map((c) => {
    const m = computeCompanyMetrics(c);
    const l = m.latestPeriod;
    return {
      Ticker: c.ticker,
      Company: c.name,
      Industry: c.industry,
      Country: c.country,
      Period: l.period,
      Revenue_INR_Cr: l.revenue,
      Operating_Expenses_INR_Cr: l.operatingExpenses,
      EBITDA_INR_Cr: l.ebitda,
      EBIT_INR_Cr: l.ebit,
      Net_Profit_INR_Cr: l.netProfit,
      Operating_CF_INR_Cr: l.operatingCashFlow,
      CapEx_INR_Cr: l.capex,
      FCF_INR_Cr: l.freeCashFlow,
      Total_Debt_INR_Cr: l.totalDebt,
      Cash_INR_Cr: l.cashAndEquivalents,
      Working_Capital_INR_Cr: l.workingCapital,
      Rev_Growth_Pct: Number(m.revenueGrowthPct.toFixed(2)),
      Net_Margin_Pct: Number(m.netProfitMarginPct.toFixed(2)),
      Ref_Share_Price_INR: c.referenceSharePrice,
      Display_Currency_Note: displayCurrency,
      Data_Type: c.meta.dataType,
      Source: c.meta.source,
      Updated: c.meta.lastUpdated,
    };
  });

  if (format === 'csv') {
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      'india_business_companies.csv'
    );
    return;
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Companies');

  const dcfRows = companies.map((c) => {
    const res = computeDCF(c, c.defaultDcf);
    return {
      Ticker: c.ticker,
      Company: c.name,
      WACC_Pct: Number(res.wacc.toFixed(2)),
      Terminal_Growth_Pct: Number(res.terminalGrowthRate.toFixed(2)),
      EV_INR_Cr: Math.round(res.enterpriseValue),
      Equity_Value_INR_Cr: Math.round(res.equityValue),
      Intrinsic_Per_Share_INR: Number(res.intrinsicValuePerShare.toFixed(2)),
      Ref_Price_INR: c.referenceSharePrice,
      Upside_Pct: Number(res.upsideDownsidePct.toFixed(2)),
      Verdict: res.valuationVerdict,
      Display_EV: formatCorporateAmount(res.enterpriseValue, displayCurrency, fxRates),
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dcfRows), 'DCF Summary');
  XLSX.writeFile(wb, 'india_business_companies_dcf.xlsx');
}

export function exportDcfToExcel(
  company: CompanyRecord,
  inputs: DCFInputs
) {
  const res = computeDCF(company, inputs);
  const wb = XLSX.utils.book_new();

  const summary = [
    { Metric: 'Company', Value: company.name },
    { Metric: 'Industry', Value: company.industry },
    { Metric: 'Forecast Years', Value: inputs.forecastYears },
    { Metric: 'WACC (%)', Value: Number(res.wacc.toFixed(2)) },
    { Metric: 'Cost of Equity (%)', Value: Number(res.costOfEquity.toFixed(2)) },
    { Metric: 'After-Tax Cost of Debt (%)', Value: Number(res.afterTaxCostOfDebt.toFixed(2)) },
    { Metric: 'Terminal Growth Rate (%)', Value: inputs.terminalGrowthRate },
    { Metric: 'Sum PV of FCFF (INR Cr)', Value: Math.round(res.sumPvFcff) },
    { Metric: 'Terminal Value (INR Cr)', Value: Math.round(res.terminalValue) },
    { Metric: 'PV of Terminal Value (INR Cr)', Value: Math.round(res.pvTerminalValue) },
    { Metric: 'Enterprise Value (INR Cr)', Value: Math.round(res.enterpriseValue) },
    { Metric: 'Less: Total Debt (INR Cr)', Value: Math.round(res.totalDebt) },
    { Metric: 'Plus: Cash & Equivalents (INR Cr)', Value: Math.round(res.cashAndEquivalents) },
    { Metric: 'Equity Value (INR Cr)', Value: Math.round(res.equityValue) },
    { Metric: 'Shares Outstanding (Cr)', Value: res.sharesOutstandingCr },
    { Metric: 'Intrinsic Value / Share (INR)', Value: Number(res.intrinsicValuePerShare.toFixed(2)) },
    { Metric: 'Reference Share Price (INR)', Value: res.referenceSharePrice },
    { Metric: 'Upside / Downside (%)', Value: Number(res.upsideDownsidePct.toFixed(2)) },
    { Metric: 'Valuation Verdict', Value: res.valuationVerdict },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'DCF Summary');

  const proj = res.projections.map((p) => ({
    Year: p.label,
    Growth_Pct: p.revenueGrowthPct,
    Revenue_Cr: Math.round(p.revenue),
    EBIT_Cr: Math.round(p.ebit),
    Tax_Cr: Math.round(p.taxExpense),
    NOPAT_Cr: Math.round(p.nopat),
    Depreciation_Cr: Math.round(p.depreciation),
    CapEx_Cr: Math.round(p.capex),
    Delta_WC_Cr: Math.round(p.changeInWorkingCapital),
    FCFF_Cr: Math.round(p.fcff),
    Discount_Factor: Number(p.discountFactor.toFixed(4)),
    PV_FCFF_Cr: Math.round(p.presentValueFcff),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(proj), 'FCFF Projections');

  const sens = res.sensitivityMatrix.map((row, rIdx) => {
    const obj: Record<string, string | number> = {
      'WACC \\ Growth': `${res.sensitivityWaccAxis[rIdx]}%`,
    };
    row.forEach((cell, cIdx) => {
      obj[`g=${res.sensitivityGrowthAxis[cIdx]}%`] = cell.valid
        ? Number((cell.intrinsicValuePerShare ?? 0).toFixed(2))
        : 'INVALID';
    });
    return obj;
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sens), 'Sensitivity');

  XLSX.writeFile(wb, `dcf_valuation_${company.ticker.toLowerCase()}.xlsx`);
}

export function exportProductsToExcel(
  products: ProductRecord[],
  format: 'xlsx' | 'csv' = 'xlsx'
) {
  const rows = products.map((p) => {
    const a = computeProductDiscount(p);
    return {
      SKU: p.sku,
      Product: p.name,
      Category: p.category,
      Manufacturer: p.manufacturer,
      Selling_Price: p.sellingPrice,
      GST_Pct: p.gstRatePct,
      Includes_GST: p.priceIncludesGst ? 'Yes' : 'No',
      Variable_Cost: Number(a.variableCostPerUnit.toFixed(2)),
      Total_Cost: Number(a.totalRelevantCostPerUnit.toFixed(2)),
      Proposed_Discount_Pct: p.proposedDiscountPct,
      Discounted_Price: Number(a.discountedSellingPrice.toFixed(2)),
      CM_Before: Number(a.contributionBeforeDiscount.toFixed(2)),
      CM_After: Number(a.contributionAfterDiscount.toFixed(2)),
      Profit_Before_Total: Math.round(a.totalProfitBeforeDiscount),
      Profit_After_Total: Math.round(a.totalProfitAfterDiscount),
      Profit_Reduction_Pct: Number(a.profitReductionPct.toFixed(1)),
      BreakEven_Price_Gross: Number(a.breakEvenSellingPriceGross.toFixed(2)),
      Max_Safe_Discount_Pct: Number(a.maxSafeDiscountPct.toFixed(1)),
      Addl_Units_Required: a.additionalUnitsRequired ?? 'Infeasible',
      Addl_Volume_Pct_Required:
        a.additionalVolumePctRequired !== null
          ? Number(a.additionalVolumePctRequired.toFixed(1))
          : 'Infeasible',
      Decision: a.verdict,
      Reason: a.verdictReason,
    };
  });

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows));
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      'product_discount_analysis.csv'
    );
    return;
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Discount Audit');
  XLSX.writeFile(wb, 'product_discount_analysis.xlsx');
}

export function exportTradeToExcel(
  lanes: TradeLaneRecord[],
  fxRates: FXRateEntry[],
  fxShockPct: number,
  format: 'xlsx' | 'csv' = 'xlsx'
) {
  const rows = lanes.map((l) => {
    const a = computeTradeLane(l, fxRates, fxShockPct);
    return {
      Lane: l.name,
      Company: l.companyName,
      Model: l.businessModel,
      Origin: l.originCountry,
      Destination: l.destinationCountry,
      Purchase_Currency: l.purchaseCurrency,
      Export_Currency: l.exportCurrency,
      FX_Shock_Pct: fxShockPct,
      Purchase_Cost_INR: Number(a.purchaseCostINR.toFixed(2)),
      Freight_INR: Number(a.freightINR.toFixed(2)),
      Insurance_INR: Number(a.insuranceINR.toFixed(2)),
      Customs_Duty_INR: Number(a.customsDutyINR.toFixed(2)),
      Applicable_Tax_INR: Number(a.applicableTaxINR.toFixed(2)),
      Landed_Cost_Unit_INR: Number(a.landedCostPerUnitINR.toFixed(2)),
      Domestic_Price_INR: l.domesticSellingPriceINR,
      Domestic_Margin_Pct: Number(a.domesticMarginPct.toFixed(2)),
      Export_Price_INR: Number(a.exportSellingPriceINR.toFixed(2)),
      Export_Margin_Pct: Number(a.exportMarginPct.toFixed(2)),
      Total_Import_Spend_INR: Math.round(a.totalImportExpenditureINR),
      Total_Export_Revenue_INR: Math.round(a.totalExportRevenueINR),
    };
  });

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows));
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      'import_export_trade_report.csv'
    );
    return;
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Trade Analysis');
  XLSX.writeFile(wb, 'import_export_trade_report.xlsx');
}

export function exportFullWorkbook(
  companies: CompanyRecord[],
  products: ProductRecord[],
  lanes: TradeLaneRecord[],
  fxRates: FXRateEntry[],
  displayCurrency: CurrencyCode
) {
  const wb = XLSX.utils.book_new();

  const compRows = companies.map((c) => {
    const m = computeCompanyMetrics(c);
    const l = m.latestPeriod;
    return {
      Ticker: c.ticker,
      Company: c.name,
      Industry: c.industry,
      Country: c.country,
      FY: l.period,
      Revenue_Cr: l.revenue,
      EBITDA_Cr: l.ebitda,
      EBIT_Cr: l.ebit,
      Net_Profit_Cr: l.netProfit,
      FCF_Cr: l.freeCashFlow,
      Debt_Cr: l.totalDebt,
      Cash_Cr: l.cashAndEquivalents,
      Data_Type: c.meta.dataType,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(compRows), 'Companies');

  const dcfRows = companies.map((c) => {
    const r = computeDCF(c, c.defaultDcf);
    return {
      Ticker: c.ticker,
      Company: c.name,
      WACC_Pct: Number(r.wacc.toFixed(2)),
      Terminal_g_Pct: r.terminalGrowthRate,
      EV_Cr: Math.round(r.enterpriseValue),
      Equity_Cr: Math.round(r.equityValue),
      Intrinsic_INR: Number(r.intrinsicValuePerShare.toFixed(2)),
      Ref_Price_INR: c.referenceSharePrice,
      Upside_Pct: Number(r.upsideDownsidePct.toFixed(1)),
      Verdict: r.valuationVerdict,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dcfRows), 'DCF Valuations');

  const prodRows = products.map((p) => {
    const a = computeProductDiscount(p);
    return {
      SKU: p.sku,
      Product: p.name,
      Category: p.category,
      List_Price: p.sellingPrice,
      Discount_Pct: p.proposedDiscountPct,
      CM_After: Number(a.contributionAfterDiscount.toFixed(2)),
      Max_Safe_Disc_Pct: Number(a.maxSafeDiscountPct.toFixed(1)),
      Decision: a.verdict,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'Discount Analysis');

  const tradeRows = lanes.map((t) => {
    const a = computeTradeLane(t, fxRates, 0);
    return {
      Lane: t.name,
      Model: t.businessModel,
      Origin: t.originCountry,
      Dest: t.destinationCountry,
      Landed_Cost_INR: Number(a.landedCostPerUnitINR.toFixed(2)),
      Dom_Margin_Pct: Number(a.domesticMarginPct.toFixed(1)),
      Exp_Margin_Pct: Number(a.exportMarginPct.toFixed(1)),
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tradeRows), 'Import Export');

  const fxSheet = fxRates.map((f) => ({
    Currency: f.code,
    Name: f.name,
    INR_Per_Unit: f.inrPerUnit,
    Source: f.source,
    Date: f.asOfDate,
    Display_Active: f.code === displayCurrency ? 'Yes' : 'No',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fxSheet), 'FX Rates');

  XLSX.writeFile(wb, 'india_business_dcf_intelligence_full.xlsx');
}

// ---------------------------------------------------------------------------
// Direct PDF Report Generators
// ---------------------------------------------------------------------------

function createBasePdf(title: string, subtitle: string): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setFillColor(11, 17, 24);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setTextColor(230, 237, 245);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, 40, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(142, 160, 181);
  doc.text(subtitle, 40, 54);
  doc.setTextColor(15, 23, 42);
  return doc;
}

export function exportCompanyPdfReport(
  companies: CompanyRecord[],
  displayCurrency: CurrencyCode,
  fxRates: FXRateEntry[]
) {
  const doc = createBasePdf(
    'India Business & DCF Intelligence — Company Report',
    `Generated ${new Date().toISOString().slice(0, 10)} | Display Currency: ${displayCurrency} | Includes Simulated Benchmark Data`
  );

  autoTable(doc, {
    startY: 96,
    head: [
      [
        'Company',
        'Industry',
        'FY',
        'Revenue',
        'EBITDA',
        'Net Profit',
        'FCF',
        'Growth',
        'Margin',
      ],
    ],
    body: companies.map((c) => {
      const m = computeCompanyMetrics(c);
      const l = m.latestPeriod;
      return [
        c.name,
        c.industry,
        l.period,
        formatCorporateAmount(l.revenue, displayCurrency, fxRates),
        formatCorporateAmount(l.ebitda, displayCurrency, fxRates),
        formatCorporateAmount(l.netProfit, displayCurrency, fxRates),
        formatCorporateAmount(l.freeCashFlow, displayCurrency, fxRates),
        formatPercent(m.revenueGrowthPct, 1, true),
        formatPercent(m.netProfitMarginPct, 1),
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 5 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  doc.save('india_business_company_report.pdf');
}

export function exportDcfPdfReport(
  company: CompanyRecord,
  inputs: DCFInputs
) {
  const res = computeDCF(company, inputs);
  const doc = createBasePdf(
    `DCF Valuation Memo — ${company.name}`,
    `${company.industry} | Source: ${company.meta.dataType} | Generated ${new Date().toISOString().slice(0, 10)}`
  );

  autoTable(doc, {
    startY: 96,
    head: [['Valuation Metric', 'Value', 'Key Assumption', 'Setting']],
    body: [
      ['Enterprise Value', `INR ${Math.round(res.enterpriseValue).toLocaleString('en-IN')} Cr`, 'Forecast Horizon', `${inputs.forecastYears} Years`],
      ['Less: Total Debt', `INR ${Math.round(res.totalDebt).toLocaleString('en-IN')} Cr`, 'WACC', `${res.wacc.toFixed(2)}%`],
      ['Plus: Cash & Equiv.', `INR ${Math.round(res.cashAndEquivalents).toLocaleString('en-IN')} Cr`, 'Terminal Growth (g)', `${inputs.terminalGrowthRate.toFixed(2)}%`],
      ['Equity Value', `INR ${Math.round(res.equityValue).toLocaleString('en-IN')} Cr`, 'EBIT Margin', `${inputs.ebitMargin.toFixed(1)}%`],
      ['Intrinsic Value / Share', `INR ${res.intrinsicValuePerShare.toFixed(2)}`, 'Effective Tax Rate', `${inputs.taxRate.toFixed(1)}%`],
      ['Reference Share Price', `INR ${company.referenceSharePrice.toFixed(2)}`, 'Upside / Downside', `${res.upsideDownsidePct >= 0 ? '+' : ''}${res.upsideDownsidePct.toFixed(1)}% (${res.valuationVerdict})`],
    ],
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 240;

  autoTable(doc, {
    startY: lastY + 20,
    head: [['Year', 'Growth', 'Revenue', 'EBIT', 'NOPAT', 'D&A', 'CapEx', 'ΔWC', 'FCFF', 'PV(FCFF)']],
    body: res.projections.map((p) => [
      p.label,
      `${p.revenueGrowthPct.toFixed(1)}%`,
      Math.round(p.revenue).toLocaleString('en-IN'),
      Math.round(p.ebit).toLocaleString('en-IN'),
      Math.round(p.nopat).toLocaleString('en-IN'),
      Math.round(p.depreciation).toLocaleString('en-IN'),
      Math.round(p.capex).toLocaleString('en-IN'),
      Math.round(p.changeInWorkingCapital).toLocaleString('en-IN'),
      Math.round(p.fcff).toLocaleString('en-IN'),
      Math.round(p.presentValueFcff).toLocaleString('en-IN'),
    ]),
    styles: { fontSize: 7.5, cellPadding: 4 },
    headStyles: { fillColor: [17, 26, 36] },
  });

  doc.save(`dcf_memo_${company.ticker.toLowerCase()}.pdf`);
}

export function exportDiscountPdfReport(products: ProductRecord[]) {
  const doc = createBasePdf(
    'Product Discount Profitability Audit',
    `Generated ${new Date().toISOString().slice(0, 10)} | GST-Adjusted Unit Contribution Analysis`
  );

  autoTable(doc, {
    startY: 96,
    head: [['Product', 'Category', 'Price', 'Disc %', 'CM After', 'Max Safe %', 'Vol Lift Req.', 'Verdict']],
    body: products.map((p) => {
      const a = computeProductDiscount(p);
      return [
        p.name,
        p.category,
        formatUnitMoney(p.sellingPrice, p.currency, 0),
        `${p.proposedDiscountPct}%`,
        formatUnitMoney(a.contributionAfterDiscount, p.currency, 0),
        `${a.maxSafeDiscountPct.toFixed(1)}%`,
        a.additionalVolumePctRequired !== null
          ? `+${a.additionalVolumePctRequired.toFixed(1)}%`
          : 'Infeasible',
        a.verdict,
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 4.5 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  doc.save('product_discount_audit.pdf');
}

export function exportTradePdfReport(
  lanes: TradeLaneRecord[],
  fxRates: FXRateEntry[],
  fxShockPct: number
) {
  const doc = createBasePdf(
    'Import & Export Landed Cost Report',
    `Generated ${new Date().toISOString().slice(0, 10)} | FX Shock Applied: ${fxShockPct >= 0 ? '+' : ''}${fxShockPct}%`
  );

  autoTable(doc, {
    startY: 96,
    head: [['Trade Lane', 'Origin → Dest', 'Model', 'Landed Cost (INR)', 'Dom. Margin', 'Exp. Margin']],
    body: lanes.map((l) => {
      const a = computeTradeLane(l, fxRates, fxShockPct);
      return [
        l.name,
        `${l.originCountry} → ${l.destinationCountry}`,
        l.businessModel,
        formatUnitMoney(a.landedCostPerUnitINR, 'INR', 0),
        formatPercent(a.domesticMarginPct, 1),
        l.exportSellingPrice > 0 ? formatPercent(a.exportMarginPct, 1) : 'N/A',
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 4.5 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  doc.save('import_export_trade_report.pdf');
}

// ---------------------------------------------------------------------------
// CSV / Excel File Upload Parser
// ---------------------------------------------------------------------------

export async function parseSpreadsheetFile(
  file: File
): Promise<{ rows: Record<string, unknown>[]; columns: string[] }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('The uploaded workbook contains no sheets.');
  }
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { rows, columns };
}

export function downloadUploadTemplate(type: 'companies' | 'products' | 'trade') {
  const wb = XLSX.utils.book_new();
  if (type === 'companies') {
    const sample = [
      {
        ticker: 'MYCO',
        name: 'Sample India Enterprise Ltd',
        industry: 'IT & Software',
        country: 'India',
        period: 'FY26',
        revenue: 25000,
        operatingExpenses: 19000,
        depreciation: 800,
        ebitda: 6000,
        ebit: 5200,
        netProfit: 3900,
        operatingCashFlow: 5400,
        capex: 900,
        freeCashFlow: 4500,
        totalDebt: 1200,
        cashAndEquivalents: 4800,
        workingCapital: 2100,
        sharesOutstandingCr: 100,
        referenceSharePrice: 850,
        source: 'Annual Report FY26',
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sample), 'Companies');
    XLSX.writeFile(wb, 'template_companies_upload.xlsx');
  } else if (type === 'products') {
    const sample = [
      {
        sku: 'CUST-01',
        name: 'Herbal Face Wash (150ml)',
        category: 'Non-Technical',
        manufacturer: 'My Brand Ltd',
        sellingPrice: 249,
        gstRatePct: 18,
        priceIncludesGst: 'Yes',
        manufacturingCost: 65,
        transportationCost: 10,
        packagingCost: 15,
        importDutyPct: 0,
        customsExpense: 0,
        warehousingCost: 6,
        distributionCost: 14,
        marketingCost: 12,
        fixedCostAllocatedPerUnit: 10,
        baselineUnits: 5000,
        proposedDiscountPct: 15,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sample), 'Products');
    XLSX.writeFile(wb, 'template_products_upload.xlsx');
  } else {
    const sample = [
      {
        name: 'EV Battery Cell Import',
        companyName: 'Indus Motors & Mobility',
        productName: 'LFP Cell Pack',
        businessModel: 'Import Raw Materials',
        originCountry: 'China',
        destinationCountry: 'India',
        purchaseCurrency: 'USD',
        exportCurrency: 'USD',
        importPurchasePrice: 120,
        freightCost: 8,
        insuranceCost: 1.5,
        customsDutyPct: 5,
        applicableTaxPct: 18,
        portHandling: 250,
        warehousingCost: 180,
        distributorMarginPct: 6,
        domesticSellingPriceINR: 16500,
        exportSellingPrice: 0,
        volumeUnits: 10000,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sample), 'TradeLanes');
    XLSX.writeFile(wb, 'template_trade_upload.xlsx');
  }
}
