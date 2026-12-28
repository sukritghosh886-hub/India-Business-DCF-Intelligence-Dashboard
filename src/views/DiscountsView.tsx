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
  ReferenceLine,
} from 'recharts';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { computeProductDiscount } from '../engine/calculations.ts';
import { formatPercent, formatUnitMoney } from '../engine/formatters.ts';
import type { ProductCategory, ProductRecord } from '../types/finance.ts';
import { FormulaCard } from '../components/FormulaCard.tsx';
import {
  exportDiscountPdfReport,
  exportProductsToExcel,
} from '../services/exportImport.ts';

export function DiscountsView() {
  const {
    products,
    selectedProductId,
    setSelectedProductId,
    updateProduct,
    theme,
    notify,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'All'>('All');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.manufacturer.toLowerCase().includes(q) ||
        p.subCategory.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, search]);

  const activeProduct = useMemo(
    () =>
      products.find((p) => p.id === selectedProductId) ??
      filtered[0] ??
      products[0],
    [products, filtered, selectedProductId]
  );

  const analysis = useMemo(
    () => (activeProduct ? computeProductDiscount(activeProduct) : null),
    [activeProduct]
  );

  const curveData = useMemo(() => {
    if (!activeProduct) return [];
    return [0, 5, 10, 15, 20, 25, 30, 35, 40].map((d) => {
      const a = computeProductDiscount(activeProduct, d);
      return {
        discount: `${d}%`,
        cmUnit: Number(a.contributionAfterDiscount.toFixed(1)),
        profitTotal: Math.round(a.totalProfitAfterDiscount),
      };
    });
  }, [activeProduct]);

  const updateField = <K extends keyof ProductRecord>(
    field: K,
    val: ProductRecord[K]
  ) => {
    if (!activeProduct) return;
    updateProduct({
      ...activeProduct,
      [field]: val,
      meta: {
        ...activeProduct.meta,
        lastUpdated: new Date().toISOString().slice(0, 10),
        dataType: 'User Entered',
      },
    });
  };

  const renderVerdictBadge = (verdict: 'GREEN' | 'YELLOW' | 'RED', label: string) => {
    if (verdict === 'GREEN') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          GREEN · {label}
        </span>
      );
    }
    if (verdict === 'YELLOW') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          YELLOW · {label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        RED · {label}
      </span>
    );
  };

  const gridStroke = theme === 'dark' ? '#1e2c3c' : '#e2e8f0';
  const tickFill = theme === 'dark' ? '#8ea0b5' : '#64748b';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#16212e' : '#ffffff',
    border: `1px solid ${theme === 'dark' ? '#233142' : '#dce3ec'}`,
    borderRadius: '6px',
    fontSize: '12px',
    color: theme === 'dark' ? '#e6edf5' : '#0f172a',
  };

  const greenCount = products.filter((p) => computeProductDiscount(p).verdict === 'GREEN').length;
  const yellowCount = products.filter((p) => computeProductDiscount(p).verdict === 'YELLOW').length;
  const redCount = products.filter((p) => computeProductDiscount(p).verdict === 'RED').length;

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU or product..."
              className="h-9 pl-9 pr-3 w-56 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]"
            />
          </div>
          <div className="flex p-0.5 rounded-md border border-slate-200 dark:border-[#233142] bg-slate-100 dark:bg-[#0b1118]">
            {(['All', 'Non-Technical', 'Technical'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-white dark:bg-[#16212e] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-[#8ea0b5]'
                }`}
              >
                {cat === 'All' ? `All (${products.length})` : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden xl:inline text-[11px] text-slate-500 dark:text-[#8ea0b5] mr-2">
            Portfolio: <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{greenCount} GREEN</span> ·{' '}
            <span className="text-amber-600 dark:text-amber-400 font-semibold">{yellowCount} YELLOW</span> ·{' '}
            <span className="text-red-600 dark:text-red-400 font-semibold">{redCount} RED</span>
          </span>
          <button
            type="button"
            onClick={() => {
              exportProductsToExcel(filtered, 'xlsx');
              notify('Exported discount audit to Excel.', 'success');
            }}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportDiscountPdfReport(filtered);
              notify('Generated product discount PDF audit.', 'success');
            }}
            className="h-9 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            PDF Audit
          </button>
        </div>
      </div>

      {/* Main Layout: SKU Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Product List */}
        <div className="xl:col-span-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Products ({filtered.length})
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              Proposed Disc.
            </span>
          </div>
          <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-100 dark:divide-[#1a2634]">
            {filtered.map((p) => {
              const a = computeProductDiscount(p);
              const selected = activeProduct?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedProductId(p.id)}
                  className={`w-full text-left px-4 py-2.5 transition-colors ${
                    selected
                      ? 'bg-blue-50 dark:bg-blue-500/12'
                      : 'hover:bg-slate-50 dark:hover:bg-[#16212e]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-[#e6edf5] truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5] truncate">
                        {p.category} · {p.sku}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-semibold text-slate-900 dark:text-[#e6edf5]">
                        {p.proposedDiscountPct}% off
                      </div>
                      <div
                        className={`text-[10px] font-semibold ${
                          a.verdict === 'GREEN'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : a.verdict === 'YELLOW'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {a.verdict}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active SKU Analysis */}
        {activeProduct && analysis && (
          <div className="xl:col-span-8 space-y-5">
            {/* Verdict Banner */}
            <div
              className={`p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                analysis.verdict === 'GREEN'
                  ? 'border-emerald-500/40 bg-emerald-500/8'
                  : analysis.verdict === 'YELLOW'
                  ? 'border-amber-500/40 bg-amber-500/8'
                  : 'border-red-500/40 bg-red-500/8'
              }`}
            >
              <div className="space-y-1">
                {renderVerdictBadge(analysis.verdict, analysis.verdictLabel)}
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#e6edf5]">
                  {activeProduct.name}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {analysis.verdictReason}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                  Proposed Discount
                </div>
                <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {activeProduct.proposedDiscountPct}%
                </div>
              </div>
            </div>

            {/* Discount Slider */}
            <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="discount-slider"
                  className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Adjust Proposed Discount Percentage
                </label>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {formatUnitMoney(activeProduct.sellingPrice, activeProduct.currency)} →{' '}
                  <strong className="text-blue-600 dark:text-blue-400">
                    {formatUnitMoney(analysis.discountedSellingPrice, activeProduct.currency)}
                  </strong>
                </span>
              </div>
              <input
                id="discount-slider"
                type="range"
                min={0}
                max={60}
                step={0.5}
                value={activeProduct.proposedDiscountPct}
                onChange={(e) =>
                  updateField('proposedDiscountPct', Number(e.target.value))
                }
                className="w-full accent-blue-600"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-500 dark:text-[#8ea0b5]">
                <span>0%</span>
                <span>15%</span>
                <span>Max Safe: {analysis.maxSafeDiscountPct.toFixed(1)}%</span>
                <span>45%</span>
                <span>60%</span>
              </div>
            </div>

            {/* Core Unit Economics Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  l: 'Contribution / Unit (After)',
                  v: formatUnitMoney(analysis.contributionAfterDiscount, activeProduct.currency),
                  s: `Before: ${formatUnitMoney(analysis.contributionBeforeDiscount, activeProduct.currency)}`,
                },
                {
                  l: 'Total Profit (Before → After)',
                  v: formatUnitMoney(analysis.totalProfitAfterDiscount, activeProduct.currency, 0),
                  s: `Was ${formatUnitMoney(analysis.totalProfitBeforeDiscount, activeProduct.currency, 0)}`,
                },
                {
                  l: 'Profit Reduction %',
                  v: formatPercent(analysis.profitReductionPct, 1),
                  s: `Delta: ${formatUnitMoney(-analysis.profitReductionAmount, activeProduct.currency, 0)}`,
                },
                {
                  l: 'Max Safe Discount %',
                  v: formatPercent(analysis.maxSafeDiscountPct, 1),
                  s: 'Break-even ceiling',
                },
                {
                  l: 'Break-Even Price (Gross)',
                  v: formatUnitMoney(analysis.breakEvenSellingPriceGross, activeProduct.currency),
                  s: `Ex-GST: ${formatUnitMoney(analysis.breakEvenSellingPriceExGst, activeProduct.currency)}`,
                },
                {
                  l: 'Min Profitable Price',
                  v: formatUnitMoney(analysis.minProfitableSellingPriceGross, activeProduct.currency),
                  s: 'Incl. 5% safety buffer',
                },
                {
                  l: 'Extra Volume Required',
                  v:
                    analysis.additionalVolumePctRequired !== null
                      ? `+${analysis.additionalVolumePctRequired.toFixed(1)}%`
                      : 'Infeasible',
                  s:
                    analysis.additionalUnitsRequired !== null
                      ? `+${analysis.additionalUnitsRequired.toLocaleString('en-IN')} units needed`
                      : 'CM ≤ 0 worsens loss',
                },
                {
                  l: 'Net Revenue (Ex-GST)',
                  v: formatUnitMoney(analysis.discountedNetRevenuePerUnit, activeProduct.currency),
                  s: `GST ${activeProduct.gstRatePct}% ${activeProduct.priceIncludesGst ? 'incl.' : 'excl.'}`,
                },
              ].map((m) => (
                <div
                  key={m.l}
                  className="p-3 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]"
                >
                  <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">{m.l}</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5] mt-0.5">
                    {m.v}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5] truncate mt-0.5">
                    {m.s}
                  </div>
                </div>
              ))}
            </div>

            {/* Editable Cost Stack & Sensitivity Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-3">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Editable Cost Structure (per unit, {activeProduct.currency})
                </h3>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {(
                    [
                      ['sellingPrice', 'Listed Selling Price'],
                      ['gstRatePct', 'GST Rate (%)'],
                      ['manufacturingCost', 'Mfg / Procurement'],
                      ['transportationCost', 'Transportation'],
                      ['packagingCost', 'Packaging'],
                      ['importDutyPct', 'Import Duty (%)'],
                      ['customsExpense', 'Customs Expense'],
                      ['warehousingCost', 'Warehousing'],
                      ['distributionCost', 'Distribution'],
                      ['marketingCost', 'Marketing'],
                      ['fixedCostAllocatedPerUnit', 'Fixed Cost / Unit'],
                      ['baselineUnits', 'Baseline Units'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
                        {label}
                      </span>
                      <input
                        type="number"
                        step={field === 'baselineUnits' ? 100 : 1}
                        value={activeProduct[field]}
                        onChange={(e) =>
                          updateField(field, Number(e.target.value))
                        }
                        className="w-full h-8 px-2 font-mono text-xs rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                      />
                    </label>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
                  <input
                    type="checkbox"
                    checked={activeProduct.priceIncludesGst}
                    onChange={(e) =>
                      updateField('priceIncludesGst', e.target.checked)
                    }
                    className="accent-blue-600"
                  />
                  Listed selling price includes GST (MRP basis)
                </label>
              </div>

              <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-3">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Profit & Contribution Curve (0%–40% Discount)
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={curveData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="discount" tick={{ fill: tickFill, fontSize: 10 }} />
                      <YAxis yAxisId="left" tick={{ fill: tickFill, fontSize: 10 }} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: tickFill, fontSize: 10 }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 10.5 }} />
                      <ReferenceLine yAxisId="left" y={0} stroke="#ef4444" strokeDasharray="3 3" />
                      <Bar
                        yAxisId="left"
                        dataKey="profitTotal"
                        name="Total Profit"
                        fill="#3b82f6"
                        radius={[3, 3, 0, 0]}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="cmUnit"
                        name="CM / Unit"
                        stroke="#10b981"
                        strokeWidth={2}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Full Catalog Comparison Matrix */}
            <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142]">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Discount Profitability Matrix ({filtered.length} SKUs)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0b1118] text-slate-500 dark:text-[#8ea0b5]">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Product</th>
                      <th className="text-left px-3 py-2 font-medium">Type</th>
                      <th className="text-right px-3 py-2 font-mono font-medium">List</th>
                      <th className="text-right px-3 py-2 font-mono font-medium">Disc</th>
                      <th className="text-right px-3 py-2 font-mono font-medium">CM After</th>
                      <th className="text-right px-3 py-2 font-mono font-medium">Max Safe</th>
                      <th className="text-right px-3 py-2 font-mono font-medium">Vol Lift</th>
                      <th className="text-left px-3 py-2 font-medium">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
                    {filtered.map((p) => {
                      const a = computeProductDiscount(p);
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedProductId(p.id)}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#16212e]/70"
                        >
                          <td className="px-3 py-2 font-medium text-slate-900 dark:text-[#e6edf5] whitespace-nowrap">
                            {p.name}
                          </td>
                          <td className="px-3 py-2 text-slate-500 dark:text-[#8ea0b5] whitespace-nowrap">
                            {p.category}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {formatUnitMoney(p.sellingPrice, p.currency, 0)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {p.proposedDiscountPct}%
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {formatUnitMoney(a.contributionAfterDiscount, p.currency, 0)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {a.maxSafeDiscountPct.toFixed(1)}%
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {a.additionalVolumePctRequired !== null
                              ? `+${a.additionalVolumePctRequired.toFixed(1)}%`
                              : 'Infeasible'}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap font-semibold">
                            <span
                              className={
                                a.verdict === 'GREEN'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : a.verdict === 'YELLOW'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-red-600 dark:text-red-400'
                              }
                            >
                              {a.verdict}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <FormulaCard
              title="Discount Profitability & Volume Recovery Formulas"
              items={[
                {
                  label: 'Discounted Selling Price',
                  formula: 'Original Selling Price × (1 - Discount %)',
                  note: 'Applied on listed MRP before backing out GST if tax-inclusive.',
                },
                {
                  label: 'Contribution per Unit',
                  formula: 'Net Revenue (ex-GST) - Variable Cost per Unit',
                  note: 'Includes procurement, duty, freight, packaging, warehousing, distribution, and marketing.',
                },
                {
                  label: 'Required Volume Lift (%)',
                  formula: '((Old CM/unit ÷ New CM/unit) - 1) × 100',
                  note: 'Volume needed merely to maintain original total contribution. Infeasible if New CM ≤ 0.',
                },
              ]}
            />
          </div>
        )}
      </div>
    </div>
  );
}
