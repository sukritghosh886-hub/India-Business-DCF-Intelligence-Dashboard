import { useMemo } from 'react';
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
import { RotateCcw, Award } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeDiscountSimulator,
  SIMULATOR_TIERS,
} from '../engine/calculations.ts';
import { formatPercent, formatUnitMoney } from '../engine/formatters.ts';
import { INITIAL_SIMULATOR_CONFIG } from '../data/benchmarkData.ts';
import { FormulaCard } from '../components/FormulaCard.tsx';

export function SimulatorView() {
  const { simulatorConfig, setSimulatorConfig, theme } = useApp();

  const tiers = useMemo(
    () => computeDiscountSimulator(simulatorConfig),
    [simulatorConfig]
  );

  const bestContribution = tiers.find((t) => t.isBestContribution);
  const bestProfit = tiers.find((t) => t.isBestProfit);

  const bucketSummaries = useMemo(() => {
    const groups: Array<{
      title: string;
      range: string;
      rows: typeof tiers;
    }> = [
      { title: 'No Discount', range: '0%', rows: tiers.filter((t) => t.discountPct === 0) },
      { title: 'Small Discount', range: '5%–10%', rows: tiers.filter((t) => t.discountPct === 5 || t.discountPct === 10) },
      { title: 'Moderate Discount', range: '15%–20%', rows: tiers.filter((t) => t.discountPct === 15 || t.discountPct === 20) },
      { title: 'Aggressive Discount', range: '25%–30%', rows: tiers.filter((t) => t.discountPct === 25 || t.discountPct === 30) },
    ];
    return groups.map((g) => {
      const avgContrib =
        g.rows.reduce((s, r) => s + r.totalContribution, 0) / (g.rows.length || 1);
      const avgProfit =
        g.rows.reduce((s, r) => s + r.totalProfit, 0) / (g.rows.length || 1);
      const bestInGroup = g.rows.reduce((a, b) =>
        a.totalContribution >= b.totalContribution ? a : b
      );
      return {
        ...g,
        avgContrib,
        avgProfit,
        bestInGroup,
      };
    });
  }, [tiers]);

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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
            Simulate 0% to 30% discount tiers with editable price, cost, baseline demand, and volume lift assumptions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSimulatorConfig(INITIAL_SIMULATOR_CONFIG)}
          className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Load Shampoo Example
        </button>
      </div>

      {/* Optimal Strategy Banner */}
      {bestContribution && bestProfit && (
        <div className="p-4 rounded-lg border border-blue-500/40 bg-blue-500/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Award className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                Optimal Outcome Under Current Demand Assumptions
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-[#e6edf5]">
                {bestContribution.discountPct}% Discount ({bestContribution.strategyBucket}) maximizes Total Contribution at{' '}
                <span className="font-mono">
                  {formatUnitMoney(bestContribution.totalContribution, 'INR', 0)}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                Projected Net Profit: {formatUnitMoney(bestProfit.totalProfit, 'INR', 0)} on {bestProfit.projectedUnits.toLocaleString('en-IN')} units
                {bestContribution.profitDeltaVsBase >= 0 ? ' (gain vs. 0% baseline)' : ' (below 0% baseline)'}.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inputs + Strategy Buckets */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-4 p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
            Simulator Parameters
          </h2>

          <div className="space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Product Name</span>
              <input
                type="text"
                value={simulatorConfig.productName}
                onChange={(e) =>
                  setSimulatorConfig((s) => ({ ...s, productName: e.target.value }))
                }
                className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Original Price (₹)</span>
                <input
                  type="number"
                  value={simulatorConfig.originalPrice}
                  onChange={(e) =>
                    setSimulatorConfig((s) => ({ ...s, originalPrice: Number(e.target.value) }))
                  }
                  className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Variable Cost (₹)</span>
                <input
                  type="number"
                  value={simulatorConfig.variableCostPerUnit}
                  onChange={(e) =>
                    setSimulatorConfig((s) => ({ ...s, variableCostPerUnit: Number(e.target.value) }))
                  }
                  className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Baseline Units</span>
                <input
                  type="number"
                  step={50}
                  value={simulatorConfig.baseUnits}
                  onChange={(e) =>
                    setSimulatorConfig((s) => ({ ...s, baseUnits: Number(e.target.value) }))
                  }
                  className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Fixed Costs (₹)</span>
                <input
                  type="number"
                  step={1000}
                  value={simulatorConfig.fixedCostTotal}
                  onChange={(e) =>
                    setSimulatorConfig((s) => ({ ...s, fixedCostTotal: Number(e.target.value) }))
                  }
                  className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
              <input
                type="checkbox"
                checked={simulatorConfig.priceIncludesGst}
                onChange={(e) =>
                  setSimulatorConfig((s) => ({
                    ...s,
                    priceIncludesGst: e.target.checked,
                  }))
                }
                className="accent-blue-600"
              />
              Price includes GST ({simulatorConfig.gstRatePct}%)
            </label>
          </div>

          {/* Demand Lift Mode */}
          <div className="pt-3 border-t border-slate-200 dark:border-[#233142] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Expected Demand Lift
              </span>
              <div className="flex p-0.5 rounded border border-slate-200 dark:border-[#233142] bg-slate-100 dark:bg-[#0b1118]">
                {(['manual', 'elasticity'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      setSimulatorConfig((s) => ({ ...s, elasticityMode: m }))
                    }
                    className={`px-2 py-0.5 text-[11px] font-medium rounded capitalize ${
                      simulatorConfig.elasticityMode === m
                        ? 'bg-white dark:bg-[#16212e] text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-[#8ea0b5]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {simulatorConfig.elasticityMode === 'elasticity' ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-[#8ea0b5]">
                    Price Elasticity (|%ΔQ / %ΔP|)
                  </span>
                  <span className="font-mono font-semibold">
                    {simulatorConfig.priceElasticity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  value={simulatorConfig.priceElasticity}
                  onChange={(e) =>
                    setSimulatorConfig((s) => ({
                      ...s,
                      priceElasticity: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-blue-600"
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 text-xs">
                {SIMULATOR_TIERS.filter((d) => d > 0).map((d) => (
                  <label key={d} className="space-y-0.5">
                    <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
                      +{d}% Disc Lift %
                    </span>
                    <input
                      type="number"
                      value={simulatorConfig.demandLiftByDiscount[d] ?? 0}
                      onChange={(e) =>
                        setSimulatorConfig((s) => ({
                          ...s,
                          demandLiftByDiscount: {
                            ...s.demandLiftByDiscount,
                            [d]: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full h-7 px-2 font-mono text-[11px] rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="xl:col-span-8 space-y-5">
          {/* 4-Strategy Comparison Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {bucketSummaries.map((b) => (
              <div
                key={b.title}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-1"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-[#8ea0b5]">
                  {b.title} · {b.range}
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-[#e6edf5]">
                  {formatUnitMoney(b.avgContrib, 'INR', 0)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
                  Avg Contribution · Profit {formatUnitMoney(b.avgProfit, 'INR', 0)}
                </div>
              </div>
            ))}
          </div>

          {/* Chart */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
              Total Contribution, Profit & Required Volume Lift by Discount Tier
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={tiers.map((t) => ({ ...t, label: `${t.discountPct}%` }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="label" tick={{ fill: tickFill, fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fill: tickFill, fontSize: 10 }} />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fill: tickFill, fontSize: 10 }}
                    unit="%"
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine yAxisId="left" y={0} stroke="#ef4444" strokeDasharray="3 3" />
                  <Bar yAxisId="left" dataKey="totalContribution" name="Total Contribution (₹)" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                  <Bar yAxisId="left" dataKey="totalProfit" name="Net Profit (₹)" fill="#10b981" radius={[3, 3, 0, 0]} />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="requiredVolumeLiftPct"
                    name="Req. Vol Lift (%)"
                    stroke="#f59e0b"
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Full Tier Table */}
          <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0b1118] text-slate-500 dark:text-[#8ea0b5]">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Discount</th>
                    <th className="text-right px-3 py-2 font-mono font-medium">Price</th>
                    <th className="text-right px-3 py-2 font-mono font-medium">CM/Unit</th>
                    <th className="text-right px-3 py-2 font-mono font-medium">Assumed Units</th>
                    <th className="text-right px-3 py-2 font-mono font-medium">Revenue</th>
                    <th className="text-right px-3 py-2 font-mono font-medium">Contribution</th>
                    <th className="text-right px-3 py-2 font-mono font-medium">Net Profit</th>
                    <th className="text-right px-3 py-2 font-mono font-medium">Req. Vol Lift</th>
                    <th className="text-left px-3 py-2 font-medium">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
                  {tiers.map((t) => (
                    <tr
                      key={t.discountPct}
                      className={
                        t.isBestContribution
                          ? 'bg-blue-500/10 font-medium'
                          : 'hover:bg-slate-50 dark:hover:bg-[#16212e]/60'
                      }
                    >
                      <td className="px-3 py-2 whitespace-nowrap font-semibold">
                        {t.discountPct}%
                        {t.isBestContribution && (
                          <span className="ml-1.5 text-[10px] text-blue-600 dark:text-blue-400">
                            (Best)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatUnitMoney(t.sellingPriceGross, 'INR', 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatUnitMoney(t.contributionPerUnit, 'INR', 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {t.projectedUnits.toLocaleString('en-IN')}
                        <span className="text-[10px] text-slate-500 ml-1">
                          (+{t.assumedDemandLiftPct}%)
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatUnitMoney(t.totalRevenue, 'INR', 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatUnitMoney(t.totalContribution, 'INR', 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatUnitMoney(t.totalProfit, 'INR', 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {t.requiredVolumeLiftPct !== null
                          ? formatPercent(t.requiredVolumeLiftPct, 1, true)
                          : 'Infeasible'}
                      </td>
                      <td className="px-3 py-2 font-semibold">
                        <span
                          className={
                            t.verdict === 'GREEN'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : t.verdict === 'YELLOW'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }
                        >
                          {t.verdict}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <FormulaCard
            title="Break-Even Volume Logic"
            items={[
              {
                label: 'Shampoo Benchmark Intuition',
                formula: '₹200 Price - ₹130 Var. Cost = ₹70 CM/unit',
                note: 'At 20% discount (₹160), CM drops to ₹30. You need (70/30 - 1) = +133.3% extra volume just to break even on contribution!',
              },
              {
                label: 'Why Discounts Often Erode Profit',
                formula: 'Req. Units = Baseline CM Total ÷ New CM/unit',
                note: 'Lower unit contribution multiplies exponentially at deeper discounts.',
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
