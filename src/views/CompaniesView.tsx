import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Search, TrendingUp, FileDown } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { computeCompanyMetrics } from '../engine/calculations.ts';
import {
  formatCorporateAmount,
  formatPercent,
  formatSharePrice,
} from '../engine/formatters.ts';
import type { IndustrySector } from '../types/finance.ts';
import {
  exportCompaniesToExcel,
  exportCompanyPdfReport,
} from '../services/exportImport.ts';

const SECTORS: Array<IndustrySector | 'All'> = [
  'All',
  'IT & Software',
  'FMCG & Consumer Goods',
  'Food Processing & Agri',
  'Automobile Manufacturing',
  'Electronics Manufacturing',
  'Pharmaceuticals',
  'Oil & Energy',
  'Steel & Industrials',
  'International in India',
];

export function CompaniesView() {
  const {
    companies,
    selectedCompanyId,
    setSelectedCompanyId,
    setActiveModule,
    filters,
    fxRates,
    theme,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<IndustrySector | 'All'>('All');
  const [periodMode, setPeriodMode] = useState<'annual' | 'quarterly'>('annual');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (sectorFilter !== 'All' && c.industry !== sectorFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.ticker.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q)
      );
    });
  }, [companies, search, sectorFilter]);

  const activeCompany = useMemo(() => {
    return (
      companies.find((c) => c.id === selectedCompanyId) ??
      filtered[0] ??
      companies[0]
    );
  }, [companies, filtered, selectedCompanyId]);

  const metrics = useMemo(
    () => (activeCompany ? computeCompanyMetrics(activeCompany) : null),
    [activeCompany]
  );

  const series = activeCompany
    ? periodMode === 'annual'
      ? activeCompany.annual
      : activeCompany.quarterly
    : [];

  const chartData = series.map((p) => ({
    period: p.period,
    revenue: p.revenue,
    ebitda: p.ebitda,
    netProfit: p.netProfit,
    fcf: p.freeCashFlow,
    margin: p.revenue > 0 ? Number(((p.netProfit / p.revenue) * 100).toFixed(1)) : 0,
  }));

  const gridStroke = theme === 'dark' ? '#1e2c3c' : '#e2e8f0';
  const tickFill = theme === 'dark' ? '#8ea0b5' : '#64748b';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#16212e' : '#ffffff',
    border: `1px solid ${theme === 'dark' ? '#233142' : '#dce3ec'}`,
    borderRadius: '6px',
    fontSize: '12px',
    color: theme === 'dark' ? '#e6edf5' : '#0f172a',
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, ticker, or sector..."
              className="w-full h-9 pl-9 pr-3 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-slate-900 dark:text-[#e6edf5]"
            />
          </div>
          <select
            value={sectorFilter}
            onChange={(e) =>
              setSectorFilter(e.target.value as IndustrySector | 'All')
            }
            className="h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-slate-900 dark:text-[#e6edf5]"
          >
            {SECTORS.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All 9 Industries' : s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              exportCompaniesToExcel(
                filtered,
                filters.displayCurrency,
                fxRates,
                'csv'
              );
              notify('Exported filtered companies to CSV.', 'success');
            }}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16212e] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              exportCompaniesToExcel(
                filtered,
                filters.displayCurrency,
                fxRates,
                'xlsx'
              );
              notify('Exported filtered companies to Excel.', 'success');
            }}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#16212e] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportCompanyPdfReport(filtered, filters.displayCurrency, fxRates);
              notify('Generated company financial PDF report.', 'success');
            }}
            className="h-9 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            PDF Report
          </button>
        </div>
      </div>

      {/* Main Split: Company Directory + Deep Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Directory Table */}
        <div className="xl:col-span-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Company Universe ({filtered.length})
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              FY26 Snapshot
            </span>
          </div>
          <div className="max-h-[600px] overflow-y-auto divide-y divide-slate-100 dark:divide-[#1a2634]">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-[#8ea0b5]">
                No companies match the current search or industry filter.
              </div>
            ) : (
              filtered.map((c) => {
                const m = computeCompanyMetrics(c);
                const selected = activeCompany?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCompanyId(c.id)}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      selected
                        ? 'bg-blue-50 dark:bg-blue-500/12'
                        : 'hover:bg-slate-50 dark:hover:bg-[#16212e]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-[#e6edf5] truncate">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5] truncate mt-0.5">
                          {c.industry} · {c.country}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5]">
                          {formatCorporateAmount(
                            m.latestPeriod.revenue,
                            filters.displayCurrency,
                            fxRates
                          )}
                        </div>
                        <div
                          className={`font-mono text-[11px] tabular-nums ${
                            m.revenueGrowthPct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatPercent(m.revenueGrowthPct, 1, true)} YoY
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Company Deep-Dive */}
        {activeCompany && metrics && (
          <div className="xl:col-span-8 space-y-5">
            {/* Header Card */}
            <div className="p-5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#8ea0b5]">
                    <span className="font-mono font-medium text-blue-600 dark:text-blue-400">
                      {activeCompany.ticker}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeCompany.industry}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeCompany.country}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeCompany.meta.dataType}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#e6edf5]">
                    {activeCompany.name}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-[#8ea0b5]">
                    {activeCompany.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedCompanyId(activeCompany.id);
                    setActiveModule('dcf');
                  }}
                  className="px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  Open DCF Valuation
                </button>
              </div>

              {/* Key Snapshot Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-[#233142]">
                {[
                  {
                    l: 'Revenue (FY26)',
                    v: formatCorporateAmount(metrics.latestPeriod.revenue, filters.displayCurrency, fxRates),
                  },
                  {
                    l: 'EBITDA / Margin',
                    v: `${formatCorporateAmount(metrics.latestPeriod.ebitda, filters.displayCurrency, fxRates)} · ${formatPercent(metrics.ebitdaMarginPct)}`,
                  },
                  {
                    l: 'Net Profit / Margin',
                    v: `${formatCorporateAmount(metrics.latestPeriod.netProfit, filters.displayCurrency, fxRates)} · ${formatPercent(metrics.netProfitMarginPct)}`,
                  },
                  {
                    l: 'Free Cash Flow',
                    v: formatCorporateAmount(metrics.latestPeriod.freeCashFlow, filters.displayCurrency, fxRates),
                  },
                  {
                    l: 'Total Debt',
                    v: formatCorporateAmount(metrics.latestPeriod.totalDebt, filters.displayCurrency, fxRates),
                  },
                  {
                    l: 'Cash & Equivalents',
                    v: formatCorporateAmount(metrics.latestPeriod.cashAndEquivalents, filters.displayCurrency, fxRates),
                  },
                  {
                    l: 'Working Capital',
                    v: formatCorporateAmount(metrics.latestPeriod.workingCapital, filters.displayCurrency, fxRates),
                  },
                  {
                    l: 'Ref. Share Price',
                    v: formatSharePrice(activeCompany.referenceSharePrice, filters.displayCurrency, fxRates),
                  },
                ].map((item) => (
                  <div key={item.l}>
                    <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                      {item.l}
                    </div>
                    <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5] mt-0.5">
                      {item.v}
                    </div>
                  </div>
                ))}
              </div>

              {/* Provenance Footer */}
              <div className="pt-3 border-t border-slate-100 dark:border-[#1a2634] flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                <span>Source: {activeCompany.meta.source}</span>
                <span>Period: {activeCompany.meta.reportingPeriod}</span>
                <span>Updated: {activeCompany.meta.lastUpdated}</span>
                <span>Base Currency: {activeCompany.meta.currency}</span>
              </div>
            </div>

            {/* Period Toggle & Trend Chart */}
            <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
                    Financial Performance Trends
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                    Revenue, EBITDA, Net Profit, FCF (INR Cr) & Net Margin (%)
                  </p>
                </div>
                <div className="flex items-center p-0.5 rounded-md border border-slate-200 dark:border-[#233142] bg-slate-100 dark:bg-[#0b1118]">
                  {(['annual', 'quarterly'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPeriodMode(mode)}
                      className={`px-3 py-1 text-xs font-medium rounded capitalize transition-colors ${
                        periodMode === mode
                          ? 'bg-white dark:bg-[#16212e] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-[#8ea0b5]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="period" tick={{ fill: tickFill, fontSize: 11 }} />
                    <YAxis yAxisId="left" tick={{ fill: tickFill, fontSize: 10 }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fill: tickFill, fontSize: 10 }}
                      unit="%"
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar yAxisId="left" dataKey="revenue" name="Revenue (Cr)" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                    <Bar yAxisId="left" dataKey="ebitda" name="EBITDA (Cr)" fill="#10b981" radius={[3, 3, 0, 0]} />
                    <Bar yAxisId="left" dataKey="fcf" name="Free Cash Flow (Cr)" fill="#6366f1" radius={[3, 3, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="margin"
                      name="Net Margin (%)"
                      stroke="#f59e0b"
                      strokeWidth={2}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Detailed Multi-Period Statement Table */}
            <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142]">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {periodMode === 'annual' ? 'Annual' : 'Quarterly'} Financial Statements (INR Cr)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0b1118] text-slate-500 dark:text-[#8ea0b5]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-medium">Line Item</th>
                      {series.map((p) => (
                        <th key={p.period} className="text-right px-3 py-2.5 font-mono font-medium">
                          {p.period}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
                    {[
                      { label: 'Revenue', key: 'revenue' as const },
                      { label: 'Operating Expenses', key: 'operatingExpenses' as const },
                      { label: 'EBITDA', key: 'ebitda' as const, bold: true },
                      { label: 'Depreciation & Amort.', key: 'depreciation' as const },
                      { label: 'EBIT', key: 'ebit' as const, bold: true },
                      { label: 'Net Profit', key: 'netProfit' as const, bold: true },
                      { label: 'Operating Cash Flow', key: 'operatingCashFlow' as const },
                      { label: 'Capital Expenditure', key: 'capex' as const },
                      { label: 'Free Cash Flow', key: 'freeCashFlow' as const, bold: true },
                      { label: 'Total Debt', key: 'totalDebt' as const },
                      { label: 'Cash & Equivalents', key: 'cashAndEquivalents' as const },
                      { label: 'Working Capital', key: 'workingCapital' as const },
                    ].map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-[#16212e]/60">
                        <td
                          className={`px-4 py-2 whitespace-nowrap ${
                            row.bold
                              ? 'font-semibold text-slate-900 dark:text-[#e6edf5]'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {row.label}
                        </td>
                        {series.map((p) => (
                          <td
                            key={p.period}
                            className={`text-right px-3 py-2 font-mono tabular-nums whitespace-nowrap ${
                              row.bold
                                ? 'font-semibold text-slate-900 dark:text-[#e6edf5]'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {p[row.key].toLocaleString('en-IN')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
