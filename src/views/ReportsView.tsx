import { useState } from 'react';
import { FileDown, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  exportCompaniesToExcel,
  exportCompanyPdfReport,
  exportDcfPdfReport,
  exportDcfToExcel,
  exportDiscountPdfReport,
  exportFullWorkbook,
  exportProductsToExcel,
  exportTradePdfReport,
  exportTradeToExcel,
} from '../services/exportImport.ts';

export function ReportsView() {
  const {
    companies,
    products,
    tradeLanes,
    fxRates,
    fxShockPct,
    filters,
    notify,
  } = useApp();

  const [dcfCompanyId, setDcfCompanyId] = useState(companies[0]?.id ?? '');
  const activeDcfCompany =
    companies.find((c) => c.id === dcfCompanyId) ?? companies[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
            Financial Reports & Dataset Exports
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
            Download direct PDF memos, multi-sheet Excel workbooks (.xlsx), or CSV datasets reflecting your latest edits and FX rates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          Print Screen
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Full Workbook */}
        <div className="p-5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              Complete Bundle
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#e6edf5]">
              Master Excel Workbook
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
              5 worksheets: Companies, DCF Valuations, Product Discount Analysis, Import/Export Lanes, and FX Reference Rates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exportFullWorkbook(
                companies,
                products,
                tradeLanes,
                fxRates,
                filters.displayCurrency
              );
              notify('Downloaded master Excel workbook.', 'success');
            }}
            className="h-9 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" />
            Download Full .xlsx
          </button>
        </div>

        {/* Company Financials */}
        <div className="p-5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-[#8ea0b5]">
              Module 1 · {companies.length} Companies
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#e6edf5]">
              Company Financial Report
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
              Revenue, EBITDA, EBIT, net profit, FCF, debt, cash, working capital, growth, and margin summary.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                exportCompanyPdfReport(companies, filters.displayCurrency, fxRates);
                notify('Downloaded Company Financial PDF.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => {
                exportCompaniesToExcel(companies, filters.displayCurrency, fxRates, 'xlsx');
                notify('Downloaded Company Excel file.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportCompaniesToExcel(companies, filters.displayCurrency, fxRates, 'csv');
                notify('Downloaded Company CSV file.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              CSV
            </button>
          </div>
        </div>

        {/* DCF Valuation Memo */}
        <div className="p-5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500 dark:text-[#8ea0b5]">
              Module 2 · DCF Valuation
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#e6edf5]">
              DCF Valuation Memo
            </h3>
            <select
              value={dcfCompanyId}
              onChange={(e) => setDcfCompanyId(e.target.value)}
              className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (activeDcfCompany) {
                  exportDcfPdfReport(activeDcfCompany, activeDcfCompany.defaultDcf);
                  notify(`Downloaded DCF Memo for ${activeDcfCompany.name}.`, 'success');
                }
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              PDF Memo
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeDcfCompany) {
                  exportDcfToExcel(activeDcfCompany, activeDcfCompany.defaultDcf);
                  notify(`Downloaded DCF Excel for ${activeDcfCompany.name}.`, 'success');
                }
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              Excel Model
            </button>
          </div>
        </div>

        {/* Product Discount Audit */}
        <div className="p-5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-[#8ea0b5]">
              Module 3 · {products.length} Products
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#e6edf5]">
              Discount Profitability Audit
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
              GST-adjusted unit contribution, max safe discount %, required volume lift, and GREEN/YELLOW/RED verdicts.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                exportDiscountPdfReport(products);
                notify('Downloaded Product Discount PDF.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => {
                exportProductsToExcel(products, 'xlsx');
                notify('Downloaded Product Excel file.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportProductsToExcel(products, 'csv');
                notify('Downloaded Product CSV file.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              CSV
            </button>
          </div>
        </div>

        {/* Import / Export Report */}
        <div className="p-5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-[#8ea0b5]">
              Module 4 · {tradeLanes.length} Trade Lanes
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#e6edf5]">
              Import & Export Trade Report
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
              Landed cost build-up, FX shock impact ({fxShockPct >= 0 ? '+' : ''}{fxShockPct}%), domestic vs. export margins.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                exportTradePdfReport(tradeLanes, fxRates, fxShockPct);
                notify('Downloaded Trade PDF report.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => {
                exportTradeToExcel(tradeLanes, fxRates, fxShockPct, 'xlsx');
                notify('Downloaded Trade Excel file.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportTradeToExcel(tradeLanes, fxRates, fxShockPct, 'csv');
                notify('Downloaded Trade CSV file.', 'success');
              }}
              className="h-8 rounded border border-slate-200 dark:border-[#233142] hover:bg-slate-50 dark:hover:bg-[#16212e] text-xs font-semibold"
            >
              CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
