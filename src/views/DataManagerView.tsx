import { useState } from 'react';
import { Upload, FileDown, RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  downloadUploadTemplate,
  parseSpreadsheetFile,
} from '../services/exportImport.ts';
import type {
  CompanyRecord,
  CurrencyCode,
  IndustrySector,
  ProductCategory,
  ProductRecord,
  TradeBusinessModel,
  TradeLaneRecord,
} from '../types/finance.ts';

export function DataManagerView() {
  const {
    companies,
    products,
    tradeLanes,
    fxRates,
    updateFxRate,
    addCompany,
    addProduct,
    addTradeLane,
    resetAllData,
    notify,
  } = useApp();

  const [uploadTarget, setUploadTarget] = useState<'companies' | 'products' | 'trade'>('companies');
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [previewCols, setPreviewCols] = useState<string[]>([]);
  const [uploadStatus, setUploadStatus] = useState<{
    tone: 'ok' | 'err';
    msg: string;
  } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus(null);
    try {
      const { rows, columns } = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        setUploadStatus({ tone: 'err', msg: 'No rows found in uploaded file.' });
        return;
      }
      setPreviewRows(rows);
      setPreviewCols(columns);
      setUploadStatus({
        tone: 'ok',
        msg: `Parsed ${rows.length} row(s) from "${file.name}". Review preview and click Import.`,
      });
    } catch (err) {
      setUploadStatus({
        tone: 'err',
        msg: (err as Error).message || 'Could not parse spreadsheet file.',
      });
    }
    e.target.value = '';
  };

  const handleCommitImport = () => {
    const today = new Date().toISOString().slice(0, 10);
    let imported = 0;

    if (uploadTarget === 'companies') {
      previewRows.forEach((r, idx) => {
        const name = String(r.name ?? r.Company ?? '').trim();
        const rev = Number(r.revenue ?? r.Revenue_INR_Cr ?? 0);
        if (!name || rev <= 0) return;
        const ebitda = Number(r.ebitda ?? r.EBITDA_INR_Cr ?? rev * 0.18);
        const dep = Number(r.depreciation ?? rev * 0.03);
        const ebit = Number(r.ebit ?? r.EBIT_INR_Cr ?? ebitda - dep);
        const np = Number(r.netProfit ?? r.Net_Profit_INR_Cr ?? ebit * 0.72);
        const ocf = Number(r.operatingCashFlow ?? ebitda * 0.85);
        const capex = Number(r.capex ?? rev * 0.04);
        const fcf = Number(r.freeCashFlow ?? r.FCF_INR_Cr ?? ocf - capex);
        const debt = Number(r.totalDebt ?? r.Total_Debt_INR_Cr ?? 0);
        const cash = Number(r.cashAndEquivalents ?? r.Cash_INR_Cr ?? 0);
        const wc = Number(r.workingCapital ?? rev * 0.08);
        const periodLabel = String(r.period ?? r.Period ?? 'FY26');

        const baseYear = {
          period: periodLabel,
          revenue: rev,
          operatingExpenses: rev - ebitda,
          depreciation: dep,
          ebitda,
          ebit,
          netProfit: np,
          operatingCashFlow: ocf,
          capex,
          freeCashFlow: fcf,
          totalDebt: debt,
          cashAndEquivalents: cash,
          workingCapital: wc,
        };

        const rec: CompanyRecord = {
          id: `up-co-${Date.now()}-${idx}`,
          ticker: String(r.ticker ?? r.Ticker ?? `UP${idx + 1}`).toUpperCase(),
          name,
          industry: (String(r.industry ?? r.Industry ?? 'IT & Software') as IndustrySector),
          country: String(r.country ?? r.Country ?? 'India'),
          isInternational: String(r.country ?? 'India') !== 'India',
          exchange: 'Uploaded Dataset',
          sharesOutstandingCr: Number(r.sharesOutstandingCr ?? 100) || 100,
          referenceSharePrice: Number(r.referenceSharePrice ?? r.Ref_Share_Price_INR ?? 500) || 500,
          description: `Uploaded via CSV/Excel on ${today}.`,
          annual: [
            { ...baseYear, period: 'FY25', revenue: Math.round(rev * 0.9), ebitda: Math.round(ebitda * 0.89), ebit: Math.round(ebit * 0.89), netProfit: Math.round(np * 0.89), freeCashFlow: Math.round(fcf * 0.88) },
            baseYear,
          ],
          quarterly: [
            { ...baseYear, period: 'Q1 FY26', revenue: Math.round(rev * 0.24) },
            { ...baseYear, period: 'Q2 FY26', revenue: Math.round(rev * 0.25) },
            { ...baseYear, period: 'Q3 FY26', revenue: Math.round(rev * 0.25) },
            { ...baseYear, period: 'Q4 FY26', revenue: Math.round(rev * 0.26) },
          ],
          defaultDcf: {
            forecastYears: 5,
            revenueGrowthRates: [10, 9.5, 9, 8.5, 8],
            ebitMargin: Number(((ebit / rev) * 100).toFixed(1)),
            taxRate: 25,
            depreciationPct: Number(((dep / rev) * 100).toFixed(1)),
            capexPct: Number(((capex / rev) * 100).toFixed(1)),
            workingCapitalPctOfDeltaRev: 8,
            waccMode: 'direct',
            directWacc: 11.5,
            riskFreeRate: 6.9,
            beta: 1.0,
            equityRiskPremium: 5.5,
            costOfDebt: 8.2,
            equityWeight: 85,
            debtWeight: 15,
            terminalGrowthRate: 4.5,
          },
          meta: {
            source: String(r.source ?? r.Source ?? 'User Uploaded CSV/Excel'),
            reportingPeriod: periodLabel,
            lastUpdated: today,
            currency: 'INR',
            dataType: 'Uploaded',
          },
        };
        addCompany(rec);
        imported++;
      });
    } else if (uploadTarget === 'products') {
      previewRows.forEach((r, idx) => {
        const name = String(r.name ?? r.Product ?? '').trim();
        const price = Number(r.sellingPrice ?? r.Selling_Price ?? 0);
        if (!name || price <= 0) return;
        const rec: ProductRecord = {
          id: `up-pr-${Date.now()}-${idx}`,
          sku: String(r.sku ?? r.SKU ?? `UP-SKU-${idx + 1}`),
          name,
          category: (String(r.category ?? r.Category ?? 'Non-Technical') === 'Technical'
            ? 'Technical'
            : 'Non-Technical') as ProductCategory,
          subCategory: 'Uploaded',
          manufacturer: String(r.manufacturer ?? r.Manufacturer ?? 'Uploaded Brand'),
          originCountry: String(r.originCountry ?? 'India'),
          currency: 'INR',
          sellingPrice: price,
          gstRatePct: Number(r.gstRatePct ?? r.GST_Pct ?? 18),
          priceIncludesGst: String(r.priceIncludesGst ?? r.Includes_GST ?? 'Yes').toLowerCase() !== 'no',
          manufacturingCost: Number(r.manufacturingCost ?? price * 0.45),
          transportationCost: Number(r.transportationCost ?? price * 0.04),
          packagingCost: Number(r.packagingCost ?? price * 0.04),
          importDutyPct: Number(r.importDutyPct ?? 0),
          customsExpense: Number(r.customsExpense ?? 0),
          warehousingCost: Number(r.warehousingCost ?? price * 0.02),
          distributionCost: Number(r.distributionCost ?? price * 0.06),
          marketingCost: Number(r.marketingCost ?? price * 0.05),
          fixedCostAllocatedPerUnit: Number(r.fixedCostAllocatedPerUnit ?? price * 0.04),
          baselineUnits: Number(r.baselineUnits ?? 1000) || 1000,
          proposedDiscountPct: Number(r.proposedDiscountPct ?? r.Proposed_Discount_Pct ?? 10),
          meta: {
            source: 'User Uploaded CSV/Excel',
            reportingPeriod: 'FY26',
            lastUpdated: today,
            currency: 'INR',
            dataType: 'Uploaded',
          },
        };
        addProduct(rec);
        imported++;
      });
    } else {
      previewRows.forEach((r, idx) => {
        const name = String(r.name ?? r.Lane ?? '').trim();
        if (!name) return;
        const rec: TradeLaneRecord = {
          id: `up-tr-${Date.now()}-${idx}`,
          name,
          companyId: companies[0]?.id ?? '',
          companyName: String(r.companyName ?? r.Company ?? 'Uploaded Enterprise'),
          productName: String(r.productName ?? name),
          businessModel: String(r.businessModel ?? 'Import Raw Materials') as TradeBusinessModel,
          originCountry: String(r.originCountry ?? r.Origin ?? 'China'),
          destinationCountry: String(r.destinationCountry ?? r.Destination ?? 'India'),
          purchaseCurrency: String(r.purchaseCurrency ?? 'USD') as CurrencyCode,
          exportCurrency: String(r.exportCurrency ?? 'USD') as CurrencyCode,
          importPurchasePrice: Number(r.importPurchasePrice ?? 100),
          freightCost: Number(r.freightCost ?? 5),
          insuranceCost: Number(r.insuranceCost ?? 1),
          customsDutyPct: Number(r.customsDutyPct ?? 7.5),
          applicableTaxPct: Number(r.applicableTaxPct ?? 18),
          portHandling: Number(r.portHandling ?? 200),
          warehousingCost: Number(r.warehousingCost ?? 150),
          distributorMarginPct: Number(r.distributorMarginPct ?? 7),
          domesticSellingPriceINR: Number(r.domesticSellingPriceINR ?? 15000),
          exportSellingPrice: Number(r.exportSellingPrice ?? 0),
          volumeUnits: Number(r.volumeUnits ?? 1000) || 1000,
          meta: {
            source: 'User Uploaded CSV/Excel',
            reportingPeriod: 'FY26',
            lastUpdated: today,
            currency: String(r.purchaseCurrency ?? 'USD') as CurrencyCode,
            dataType: 'Uploaded',
          },
        };
        addTradeLane(rec);
        imported++;
      });
    }

    setPreviewRows([]);
    setPreviewCols([]);
    if (imported > 0) {
      notify(`Imported ${imported} ${uploadTarget} record(s) into workspace.`, 'success');
      setUploadStatus({
        tone: 'ok',
        msg: `Successfully imported ${imported} record(s) into browser storage.`,
      });
    } else {
      setUploadStatus({
        tone: 'err',
        msg: 'No valid rows matched required columns. Download the template to verify headers.',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* CSV / Excel Upload Card */}
      <div className="p-5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
              Upload CSV or Excel (.xlsx) Datasets
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
              Replace or augment simulated benchmarks with audited annual report, SKU, or trade data. Stored locally in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAllData}
            className="h-9 px-3 rounded-md border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-medium flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Defaults
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex p-0.5 rounded-md border border-slate-200 dark:border-[#233142] bg-slate-100 dark:bg-[#0b1118]">
            {(['companies', 'products', 'trade'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setUploadTarget(t);
                  setPreviewRows([]);
                  setPreviewCols([]);
                  setUploadStatus(null);
                }}
                className={`px-3 py-1 text-xs font-medium rounded capitalize ${
                  uploadTarget === t
                    ? 'bg-white dark:bg-[#16212e] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-[#8ea0b5]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => downloadUploadTemplate(uploadTarget)}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#16212e]"
          >
            <FileDown className="w-3.5 h-3.5" />
            Download {uploadTarget} Template
          </button>

          <label className="h-9 px-3.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Select CSV / XLSX File
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        {uploadStatus && (
          <div
            className={`p-3 rounded-md text-xs flex items-center gap-2 ${
              uploadStatus.tone === 'ok'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30'
            }`}
          >
            {uploadStatus.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{uploadStatus.msg}</span>
          </div>
        )}

        {previewRows.length > 0 && (
          <div className="space-y-3">
            <div className="overflow-x-auto border border-slate-200 dark:border-[#233142] rounded-md">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 dark:bg-[#0b1118]">
                  <tr>
                    {previewCols.slice(0, 8).map((c) => (
                      <th key={c} className="text-left px-3 py-2 font-mono font-medium text-slate-600 dark:text-slate-300">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
                  {previewRows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      {previewCols.slice(0, 8).map((c) => (
                        <td key={c} className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                          {String(r[c] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={handleCommitImport}
              className="px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              Confirm & Import {previewRows.length} Row(s)
            </button>
          </div>
        )}
      </div>

      {/* FX Reference Rate Table */}
      <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142]">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Exchange-Rate Provenance Table (Editable)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-[#0b1118] text-slate-500 dark:text-[#8ea0b5]">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Currency</th>
                <th className="text-right px-4 py-2 font-mono font-medium">INR / 1 Unit</th>
                <th className="text-left px-4 py-2 font-medium">Source</th>
                <th className="text-left px-4 py-2 font-medium">As-Of Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
              {fxRates.map((f) => (
                <tr key={f.code}>
                  <td className="px-4 py-2 font-medium text-slate-900 dark:text-[#e6edf5]">
                    {f.code} · {f.name}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {f.code === 'INR' ? (
                      <span className="font-mono">1.0000</span>
                    ) : (
                      <input
                        type="number"
                        step={0.01}
                        value={f.inrPerUnit}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (v > 0) updateFxRate(f.code, v);
                        }}
                        className="w-24 text-right h-7 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                      />
                    )}
                  </td>
                  <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{f.source}</td>
                  <td className="px-4 py-2 font-mono text-slate-500 dark:text-[#8ea0b5]">{f.asOfDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Quality Audit Ledger */}
      <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142]">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Data Provenance Ledger ({companies.length + products.length + tradeLanes.length} total records)
          </h3>
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-[#0b1118] text-slate-500 dark:text-[#8ea0b5] sticky top-0">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Dataset</th>
                <th className="text-left px-4 py-2 font-medium">Record</th>
                <th className="text-left px-4 py-2 font-medium">Classification</th>
                <th className="text-left px-4 py-2 font-medium">Period</th>
                <th className="text-left px-4 py-2 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
              {companies.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-1.5 text-slate-500">Company</td>
                  <td className="px-4 py-1.5 font-medium">{c.name}</td>
                  <td className="px-4 py-1.5 text-amber-600 dark:text-amber-400">{c.meta.dataType}</td>
                  <td className="px-4 py-1.5 font-mono text-[11px]">{c.meta.reportingPeriod}</td>
                  <td className="px-4 py-1.5 font-mono text-[11px]">{c.meta.lastUpdated}</td>
                </tr>
              ))}
              {products.slice(0, 12).map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-1.5 text-slate-500">Product</td>
                  <td className="px-4 py-1.5 font-medium">{p.name}</td>
                  <td className="px-4 py-1.5 text-amber-600 dark:text-amber-400">{p.meta.dataType}</td>
                  <td className="px-4 py-1.5 font-mono text-[11px]">{p.meta.reportingPeriod}</td>
                  <td className="px-4 py-1.5 font-mono text-[11px]">{p.meta.lastUpdated}</td>
                </tr>
              ))}
              {tradeLanes.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-1.5 text-slate-500">Trade Lane</td>
                  <td className="px-4 py-1.5 font-medium">{t.name}</td>
                  <td className="px-4 py-1.5 text-amber-600 dark:text-amber-400">{t.meta.dataType}</td>
                  <td className="px-4 py-1.5 font-mono text-[11px]">{t.meta.reportingPeriod}</td>
                  <td className="px-4 py-1.5 font-mono text-[11px]">{t.meta.lastUpdated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
