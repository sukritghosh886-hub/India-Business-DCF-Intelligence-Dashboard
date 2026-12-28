import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Plus, FileDown, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { computeTradeLane } from '../engine/calculations.ts';
import { formatPercent, formatUnitMoney } from '../engine/formatters.ts';
import type {
  CurrencyCode,
  TradeBusinessModel,
  TradeLaneRecord,
} from '../types/finance.ts';
import { FormulaCard } from '../components/FormulaCard.tsx';
import {
  exportTradePdfReport,
  exportTradeToExcel,
} from '../services/exportImport.ts';

const BUSINESS_MODELS: TradeBusinessModel[] = [
  'Import Raw Materials',
  'Import Finished Products',
  'Manufacture in India',
  'Export Manufactured Products',
  'Sell Imported Goods in India',
  'Distribute Domestic Goods',
];

const CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AED', 'CNY'];

export function TradeView() {
  const {
    tradeLanes,
    addTradeLane,
    deleteTradeLane,
    companies,
    fxRates,
    updateFxRate,
    fxShockPct,
    setFxShockPct,
    theme,
    notify,
  } = useApp();

  const [modelFilter, setModelFilter] = useState<TradeBusinessModel | 'All'>('All');
  const [selectedId, setSelectedId] = useState<string>(tradeLanes[0]?.id ?? '');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newLane, setNewLane] = useState({
    name: '',
    companyId: companies[0]?.id ?? '',
    productName: '',
    businessModel: 'Import Raw Materials' as TradeBusinessModel,
    originCountry: 'China',
    destinationCountry: 'India',
    purchaseCurrency: 'USD' as CurrencyCode,
    exportCurrency: 'USD' as CurrencyCode,
    importPurchasePrice: 100,
    freightCost: 6,
    insuranceCost: 1.5,
    customsDutyPct: 7.5,
    applicableTaxPct: 18,
    portHandling: 250,
    warehousingCost: 150,
    distributorMarginPct: 8,
    domesticSellingPriceINR: 15000,
    exportSellingPrice: 0,
    volumeUnits: 1000,
  });

  const filtered = useMemo(() => {
    if (modelFilter === 'All') return tradeLanes;
    return tradeLanes.filter((t) => t.businessModel === modelFilter);
  }, [tradeLanes, modelFilter]);

  const activeLane = useMemo(
    () =>
      tradeLanes.find((t) => t.id === selectedId) ??
      filtered[0] ??
      tradeLanes[0],
    [tradeLanes, filtered, selectedId]
  );

  const activeAnalysis = useMemo(
    () =>
      activeLane ? computeTradeLane(activeLane, fxRates, fxShockPct) : null,
    [activeLane, fxRates, fxShockPct]
  );

  const marginChartData = useMemo(
    () =>
      filtered.map((t) => {
        const a = computeTradeLane(t, fxRates, fxShockPct);
        return {
          name: t.name.length > 16 ? `${t.name.slice(0, 15)}…` : t.name,
          domesticMargin: Number(a.domesticMarginPct.toFixed(1)),
          exportMargin:
            t.exportSellingPrice > 0 ? Number(a.exportMarginPct.toFixed(1)) : 0,
        };
      }),
    [filtered, fxRates, fxShockPct]
  );

  const handleAddLane = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLane.name.trim()) return;
    const comp = companies.find((c) => c.id === newLane.companyId);
    const record: TradeLaneRecord = {
      id: `tr-${Date.now()}`,
      ...newLane,
      companyName: comp?.name ?? 'Custom Enterprise',
      meta: {
        source: 'User Entered Trade Lane',
        reportingPeriod: 'FY26',
        lastUpdated: new Date().toISOString().slice(0, 10),
        currency: newLane.purchaseCurrency,
        dataType: 'User Entered',
      },
    };
    addTradeLane(record);
    setSelectedId(record.id);
    setShowAddForm(false);
    setNewLane({ ...newLane, name: '', productName: '' });
    notify(`Added trade lane "${record.name}".`, 'success');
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

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={modelFilter}
            onChange={(e) =>
              setModelFilter(e.target.value as TradeBusinessModel | 'All')
            }
            className="h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]"
          >
            <option value="All">All 6 Trade Business Models</option>
            {BUSINESS_MODELS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#16212e]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Trade Lane
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportTradeToExcel(filtered, fxRates, fxShockPct, 'xlsx');
              notify('Exported trade report to Excel.', 'success');
            }}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium flex items-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportTradePdfReport(filtered, fxRates, fxShockPct);
              notify('Generated import/export PDF report.', 'success');
            }}
            className="h-9 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" />
            PDF Report
          </button>
        </div>
      </div>

      {/* Add Trade Lane Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddLane}
          className="p-4 rounded-lg border border-blue-500/40 bg-white dark:bg-[#111a24] space-y-3"
        >
          <div className="text-xs font-semibold text-slate-900 dark:text-[#e6edf5]">
            New Import / Export Trade Lane
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <input
              required
              placeholder="Lane name"
              value={newLane.name}
              onChange={(e) => setNewLane({ ...newLane, name: e.target.value })}
              className="h-8 px-2.5 rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            />
            <input
              required
              placeholder="Product name"
              value={newLane.productName}
              onChange={(e) =>
                setNewLane({ ...newLane, productName: e.target.value })
              }
              className="h-8 px-2.5 rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            />
            <select
              value={newLane.businessModel}
              onChange={(e) =>
                setNewLane({
                  ...newLane,
                  businessModel: e.target.value as TradeBusinessModel,
                })
              }
              className="h-8 px-2 rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            >
              {BUSINESS_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={newLane.purchaseCurrency}
              onChange={(e) =>
                setNewLane({
                  ...newLane,
                  purchaseCurrency: e.target.value as CurrencyCode,
                })
              }
              className="h-8 px-2 rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  Buy in {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Import price"
              value={newLane.importPurchasePrice}
              onChange={(e) =>
                setNewLane({
                  ...newLane,
                  importPurchasePrice: Number(e.target.value),
                })
              }
              className="h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            />
            <input
              type="number"
              placeholder="Customs duty %"
              value={newLane.customsDutyPct}
              onChange={(e) =>
                setNewLane({ ...newLane, customsDutyPct: Number(e.target.value) })
              }
              className="h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            />
            <input
              type="number"
              placeholder="Domestic Price (INR)"
              value={newLane.domesticSellingPriceINR}
              onChange={(e) =>
                setNewLane({
                  ...newLane,
                  domesticSellingPriceINR: Number(e.target.value),
                })
              }
              className="h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              Save Lane
            </button>
          </div>
        </form>
      )}

      {/* FX Reference Rate Strip & Shock Slider */}
      <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              FX Reference Rates (INR per 1 unit) & Shock Simulator
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              Seeded with Dec 2026 FBIL / RBI reference rates · Click any rate to override
            </p>
          </div>
          <div className="flex items-center gap-3 min-w-[260px]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              FX Shock:{' '}
              <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                {fxShockPct >= 0 ? '+' : ''}
                {fxShockPct}%
              </span>
            </span>
            <input
              type="range"
              min={-15}
              max={15}
              step={1}
              value={fxShockPct}
              onChange={(e) => setFxShockPct(Number(e.target.value))}
              className="flex-1 accent-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {fxRates
            .filter((r) => r.code !== 'INR')
            .map((r) => (
              <div
                key={r.code}
                className="p-2.5 rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {r.code}/INR
                  </span>
                  <span>{r.asOfDate.slice(5)}</span>
                </div>
                <input
                  type="number"
                  step={0.01}
                  value={r.inrPerUnit}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (val > 0) updateFxRate(r.code, val);
                  }}
                  className="w-full mt-1 font-mono text-xs font-semibold bg-transparent text-slate-900 dark:text-[#e6edf5] focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-0.5"
                />
                <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5] truncate mt-0.5">
                  {r.source}
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Main Split: Selected Lane Breakdown + Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Table */}
        <div className="xl:col-span-7 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142]">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Trade Lanes ({filtered.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0b1118] text-slate-500 dark:text-[#8ea0b5]">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Trade Lane</th>
                  <th className="text-left px-3 py-2 font-medium">Route</th>
                  <th className="text-right px-3 py-2 font-mono font-medium">Landed (INR)</th>
                  <th className="text-right px-3 py-2 font-mono font-medium">Dom. Margin</th>
                  <th className="text-right px-3 py-2 font-mono font-medium">Exp. Margin</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
                {filtered.map((t) => {
                  const a = computeTradeLane(t, fxRates, fxShockPct);
                  const active = activeLane?.id === t.id;
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedId(t.id)}
                      className={`cursor-pointer ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-500/12'
                          : 'hover:bg-slate-50 dark:hover:bg-[#16212e]/70'
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-[#e6edf5]">
                          {t.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                          {t.businessModel} · {t.companyName}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {t.originCountry} → {t.destinationCountry}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {formatUnitMoney(a.landedCostPerUnitINR, 'INR', 0)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          a.domesticMarginPct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatPercent(a.domesticMarginPct, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {t.exportSellingPrice > 0
                          ? formatPercent(a.exportMarginPct, 1)
                          : '—'}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTradeLane(t.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-500"
                          aria-label="Delete trade lane"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Lane Landed Cost Waterfall */}
        {activeLane && activeAnalysis && (
          <div className="xl:col-span-5 p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-4">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                {activeLane.businessModel} · {activeLane.purchaseCurrency} → INR
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-[#e6edf5]">
                {activeLane.name}
              </h3>
            </div>

            <div className="space-y-1.5 text-xs border-t border-slate-200 dark:border-[#233142] pt-3">
              {[
                { l: 'Purchase / Base Cost', v: activeAnalysis.purchaseCostINR },
                { l: 'Freight Charge', v: activeAnalysis.freightINR },
                { l: 'Insurance', v: activeAnalysis.insuranceINR },
                { l: `Customs Duty (${activeLane.customsDutyPct}%)`, v: activeAnalysis.customsDutyINR },
                { l: 'Port Handling + Warehousing', v: activeAnalysis.otherImportExpensesINR },
              ].map((row) => (
                <div key={row.l} className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">{row.l}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-[#e6edf5]">
                    {formatUnitMoney(row.v, 'INR', 2)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-[#233142] font-semibold">
                <span>Landed Cost / Unit</span>
                <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {formatUnitMoney(activeAnalysis.landedCostPerUnitINR, 'INR', 2)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                <span>Applicable Tax / IGST ({activeLane.applicableTaxPct}%)</span>
                <span className="font-mono tabular-nums">
                  {formatUnitMoney(activeAnalysis.applicableTaxINR, 'INR', 2)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-[#233142]">
              <div className="p-3 rounded bg-slate-50 dark:bg-[#0b1118]">
                <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                  Domestic Margin
                </div>
                <div className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5]">
                  {formatPercent(activeAnalysis.domesticMarginPct, 1)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
                  {formatUnitMoney(activeAnalysis.domesticMarginPerUnitINR, 'INR', 0)}/unit (after {activeLane.distributorMarginPct}% dist.)
                </div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-[#0b1118]">
                <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                  Export Margin
                </div>
                <div className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5]">
                  {activeLane.exportSellingPrice > 0
                    ? formatPercent(activeAnalysis.exportMarginPct, 1)
                    : 'N/A'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
                  {activeLane.exportSellingPrice > 0
                    ? `${activeLane.exportCurrency} ${activeLane.exportSellingPrice.toLocaleString()}/unit`
                    : 'Domestic lane only'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Margin Comparison Chart */}
      <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
        <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
          Domestic vs. Export Profitability Margin (%) at {fxShockPct >= 0 ? '+' : ''}{fxShockPct}% FX Shock
        </h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={marginChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="name" tick={{ fill: tickFill, fontSize: 10 }} />
              <YAxis tick={{ fill: tickFill, fontSize: 10 }} unit="%" />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="domesticMargin" name="Domestic Margin (%)" fill="#3b82f6" radius={[3, 3, 0, 0]} />
              <Bar dataKey="exportMargin" name="Export Margin (%)" fill="#10b981" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <FormulaCard
        title="Landed Cost & Trade Margin Formulas"
        items={[
          {
            label: 'CIF Value (INR)',
            formula: '(Purchase + Freight + Insurance) × Active FX Rate',
            note: 'Converted using editable FBIL/RBI Dec 2026 reference rates plus active FX shock %.',
          },
          {
            label: 'Landed Cost / Unit',
            formula: 'CIF + Customs Duty + Port Handling + Warehousing',
            note: 'Recoverable input taxes (IGST) are tracked separately to prevent double-counting margins.',
          },
          {
            label: 'Domestic vs Export Margin',
            formula: '(Net Realization - Landed Cost) ÷ Selling Price',
            note: 'Domestic realization deducts distributor margin before comparing to landed cost.',
          },
        ]}
      />
    </div>
  );
}
