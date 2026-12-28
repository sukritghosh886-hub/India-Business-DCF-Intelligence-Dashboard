import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import { AlertTriangle, Save, Trash2, FileDown, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { computeDCF } from '../engine/calculations.ts';
import {
  formatCorporateAmount,
  formatPercent,
  formatSharePrice,
  formatUnitMoney,
} from '../engine/formatters.ts';
import type { DCFInputs } from '../types/finance.ts';
import { FormulaCard } from '../components/FormulaCard.tsx';
import {
  exportDcfPdfReport,
  exportDcfToExcel,
} from '../services/exportImport.ts';

export function DCFView() {
  const {
    companies,
    selectedCompanyId,
    setSelectedCompanyId,
    savedScenarios,
    saveDcfScenario,
    deleteDcfScenario,
    updateCompanyDcfDefaults,
    filters,
    fxRates,
    theme,
    notify,
  } = useApp();

  const company = useMemo(
    () => companies.find((c) => c.id === selectedCompanyId) ?? companies[0],
    [companies, selectedCompanyId]
  );

  const [inputs, setInputs] = useState<DCFInputs>(() => company.defaultDcf);
  const [scenarioName, setScenarioName] = useState('');

  useEffect(() => {
    setInputs(company.defaultDcf);
  }, [company.id, company.defaultDcf]);

  const result = useMemo(() => computeDCF(company, inputs), [company, inputs]);

  const updateField = <K extends keyof DCFInputs>(key: K, val: DCFInputs[K]) => {
    setInputs((prev) => ({ ...prev, [key]: val }));
  };

  const updateGrowthAt = (index: number, val: number) => {
    setInputs((prev) => {
      const next = [...prev.revenueGrowthRates];
      while (next.length < prev.forecastYears) {
        next.push(next[next.length - 1] ?? 8);
      }
      next[index] = val;
      return { ...prev, revenueGrowthRates: next };
    });
  };

  const handleSaveScenario = () => {
    if (!result.isValid) {
      notify('Cannot save invalid DCF model (check g < WACC).', 'error');
      return;
    }
    const label =
      scenarioName.trim() ||
      `Base Case (${new Date().toISOString().slice(5, 10)})`;
    saveDcfScenario({
      id: `sc-${Date.now()}`,
      companyId: company.id,
      companyName: company.name,
      scenarioName: label,
      inputs,
      enterpriseValueCr: result.enterpriseValue,
      equityValueCr: result.equityValue,
      intrinsicValuePerShare: result.intrinsicValuePerShare,
      wacc: result.wacc,
      savedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    });
    updateCompanyDcfDefaults(company.id, inputs);
    setScenarioName('');
    notify(`Saved DCF scenario "${label}".`, 'success');
  };

  const companyScenarios = savedScenarios.filter(
    (s) => s.companyId === company.id
  );

  const gridStroke = theme === 'dark' ? '#1e2c3c' : '#e2e8f0';
  const tickFill = theme === 'dark' ? '#8ea0b5' : '#64748b';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#16212e' : '#ffffff',
    border: `1px solid ${theme === 'dark' ? '#233142' : '#dce3ec'}`,
    borderRadius: '6px',
    fontSize: '12px',
    color: theme === 'dark' ? '#e6edf5' : '#0f172a',
  };

  const bridgeData = [
    { name: 'PV of FCFF', value: Math.round(result.sumPvFcff), fill: '#3b82f6' },
    { name: 'PV Terminal', value: Math.round(result.pvTerminalValue), fill: '#0ea5e9' },
    { name: 'Enterprise Val', value: Math.round(result.enterpriseValue), fill: '#6366f1' },
    { name: 'Less Debt', value: -Math.round(result.totalDebt), fill: '#ef4444' },
    { name: 'Plus Cash', value: Math.round(result.cashAndEquivalents), fill: '#10b981' },
    { name: 'Equity Value', value: Math.round(result.equityValue), fill: '#22c55e' },
  ];

  const verdictColor =
    result.valuationVerdict === 'Undervalued'
      ? 'text-emerald-600 dark:text-emerald-400'
      : result.valuationVerdict === 'Overvalued'
      ? 'text-red-600 dark:text-red-400'
      : result.valuationVerdict === 'Invalid'
      ? 'text-red-600 dark:text-red-400'
      : 'text-amber-600 dark:text-amber-400';

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={company.id}
            onChange={(e) => setSelectedCompanyId(e.target.value)}
            className="h-9 px-3 text-xs font-medium rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-slate-900 dark:text-[#e6edf5]"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.ticker})
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 dark:text-[#8ea0b5]">
            {company.industry} · Ref Price{' '}
            <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
              {formatSharePrice(
                company.referenceSharePrice,
                filters.displayCurrency,
                fxRates
              )}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInputs(company.defaultDcf)}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#16212e] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={() => {
              exportDcfToExcel(company, inputs);
              notify('Exported DCF model to Excel.', 'success');
            }}
            className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#16212e] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportDcfPdfReport(company, inputs);
              notify('Generated DCF Valuation PDF memo.', 'success');
            }}
            className="h-9 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            PDF Memo
          </button>
        </div>
      </div>

      {/* Validation Alert (Never allow g >= WACC silently) */}
      {!result.isValid && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 flex items-start gap-3 text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold">DCF Validation Warning</div>
            {result.validationErrors.map((err, i) => (
              <p key={i}>{err}</p>
            ))}
          </div>
        </div>
      )}

      {/* Headline Output KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">WACC</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5] mt-0.5">
            {formatPercent(result.wacc, 2)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
            Ke {formatPercent(result.costOfEquity, 1)} · Kd(AT) {formatPercent(result.afterTaxCostOfDebt, 1)}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Terminal Value (PV)</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5] mt-0.5">
            {result.isValid
              ? formatCorporateAmount(result.pvTerminalValue, filters.displayCurrency, fxRates)
              : 'Invalid'}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
            {result.isValid ? `${formatPercent(result.terminalValueSharePct, 1)} of EV` : 'g ≥ WACC'}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Enterprise Value</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5] mt-0.5">
            {result.isValid
              ? formatCorporateAmount(result.enterpriseValue, filters.displayCurrency, fxRates)
              : 'Invalid'}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
            {result.isValid ? `${result.impliedEvToEbitda.toFixed(1)}x EV/EBITDA` : 'Check inputs'}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Equity Value</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-[#e6edf5] mt-0.5">
            {result.isValid
              ? formatCorporateAmount(result.equityValue, filters.displayCurrency, fxRates)
              : 'Invalid'}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
            EV − Debt + Cash
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Intrinsic / Share</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-blue-600 dark:text-blue-400 mt-0.5">
            {result.isValid
              ? formatSharePrice(result.intrinsicValuePerShare, filters.displayCurrency, fxRates)
              : 'Invalid'}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
            {company.sharesOutstandingCr} Cr shares
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">Valuation Gap</div>
          <div className={`font-mono text-lg font-semibold tabular-nums mt-0.5 ${verdictColor}`}>
            {result.isValid ? formatPercent(result.upsideDownsidePct, 1, true) : 'Invalid'}
          </div>
          <div className={`text-[10px] font-semibold ${verdictColor}`}>
            {result.valuationVerdict}
          </div>
        </div>
      </div>

      {/* Assumptions Panel + Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Assumptions Controls */}
        <div className="xl:col-span-4 p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
            Model Assumptions
          </h2>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                Forecast Period (yrs)
              </span>
              <input
                type="number"
                min={3}
                max={10}
                value={inputs.forecastYears}
                onChange={(e) =>
                  updateField(
                    'forecastYears',
                    Math.max(3, Math.min(10, Number(e.target.value) || 5))
                  )
                }
                className="w-full h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                Terminal Growth g (%)
              </span>
              <input
                type="number"
                step={0.1}
                min={0}
                max={15}
                value={inputs.terminalGrowthRate}
                onChange={(e) =>
                  updateField('terminalGrowthRate', Number(e.target.value))
                }
                className={`w-full h-8 px-2.5 font-mono rounded border bg-slate-50 dark:bg-[#0b1118] ${
                  inputs.terminalGrowthRate >= result.wacc
                    ? 'border-red-500 text-red-600 dark:text-red-400'
                    : 'border-slate-200 dark:border-[#233142]'
                }`}
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                EBIT Margin (%)
              </span>
              <input
                type="number"
                step={0.5}
                value={inputs.ebitMargin}
                onChange={(e) => updateField('ebitMargin', Number(e.target.value))}
                className="w-full h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                Tax Rate (%)
              </span>
              <input
                type="number"
                step={0.5}
                min={0}
                max={99}
                value={inputs.taxRate}
                onChange={(e) => updateField('taxRate', Number(e.target.value))}
                className="w-full h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                D&A (% of Rev)
              </span>
              <input
                type="number"
                step={0.2}
                value={inputs.depreciationPct}
                onChange={(e) =>
                  updateField('depreciationPct', Number(e.target.value))
                }
                className="w-full h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                CapEx (% of Rev)
              </span>
              <input
                type="number"
                step={0.2}
                value={inputs.capexPct}
                onChange={(e) => updateField('capexPct', Number(e.target.value))}
                className="w-full h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
            </label>

            <label className="space-y-1 col-span-2">
              <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                Change in Working Capital (% of ΔRevenue)
              </span>
              <input
                type="number"
                step={0.5}
                value={inputs.workingCapitalPctOfDeltaRev}
                onChange={(e) =>
                  updateField(
                    'workingCapitalPctOfDeltaRev',
                    Number(e.target.value)
                  )
                }
                className="w-full h-8 px-2.5 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
            </label>
          </div>

          {/* WACC Mode Toggle */}
          <div className="pt-3 border-t border-slate-200 dark:border-[#233142] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                WACC Calculation
              </span>
              <div className="flex p-0.5 rounded border border-slate-200 dark:border-[#233142] bg-slate-100 dark:bg-[#0b1118]">
                {(['direct', 'capm'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateField('waccMode', m)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded uppercase ${
                      inputs.waccMode === m
                        ? 'bg-white dark:bg-[#16212e] text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-[#8ea0b5]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {inputs.waccMode === 'direct' ? (
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                  Direct WACC (%)
                </span>
                <input
                  type="number"
                  step={0.1}
                  min={0.5}
                  max={30}
                  value={inputs.directWacc}
                  onChange={(e) =>
                    updateField('directWacc', Number(e.target.value))
                  }
                  className="w-full h-8 px-2.5 font-mono text-xs rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                />
              </label>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">Risk-Free Rate (%)</span>
                  <input
                    type="number"
                    step={0.1}
                    value={inputs.riskFreeRate}
                    onChange={(e) => updateField('riskFreeRate', Number(e.target.value))}
                    className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">Beta (β)</span>
                  <input
                    type="number"
                    step={0.05}
                    value={inputs.beta}
                    onChange={(e) => updateField('beta', Number(e.target.value))}
                    className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">ERP (%)</span>
                  <input
                    type="number"
                    step={0.1}
                    value={inputs.equityRiskPremium}
                    onChange={(e) => updateField('equityRiskPremium', Number(e.target.value))}
                    className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">Cost of Debt (%)</span>
                  <input
                    type="number"
                    step={0.1}
                    value={inputs.costOfDebt}
                    onChange={(e) => updateField('costOfDebt', Number(e.target.value))}
                    className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">Equity Weight E/V (%)</span>
                  <input
                    type="number"
                    step={1}
                    min={0}
                    max={100}
                    value={inputs.equityWeight}
                    onChange={(e) => {
                      const ew = Math.max(0, Math.min(100, Number(e.target.value)));
                      setInputs((prev) => ({
                        ...prev,
                        equityWeight: ew,
                        debtWeight: 100 - ew,
                      }));
                    }}
                    className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">Debt Weight D/V (%)</span>
                  <input
                    type="number"
                    readOnly
                    value={inputs.debtWeight}
                    className="w-full h-8 px-2 font-mono rounded border border-slate-200 dark:border-[#233142] bg-slate-100 dark:bg-[#16212e] text-slate-500"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Year-by-Year Revenue Growth */}
          <div className="pt-3 border-t border-slate-200 dark:border-[#233142] space-y-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Revenue Growth Schedule (%)
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-5 xl:grid-cols-3 gap-2">
              {Array.from({ length: inputs.forecastYears }).map((_, idx) => (
                <label key={idx} className="space-y-0.5">
                  <span className="text-[10px] text-slate-500 dark:text-[#8ea0b5]">
                    Y{idx + 1}
                  </span>
                  <input
                    type="number"
                    step={0.5}
                    value={
                      inputs.revenueGrowthRates[idx] ??
                      inputs.revenueGrowthRates[
                        inputs.revenueGrowthRates.length - 1
                      ] ??
                      8
                    }
                    onChange={(e) =>
                      updateGrowthAt(idx, Number(e.target.value))
                    }
                    className="w-full h-7 px-2 font-mono text-[11px] rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Save Scenario */}
          <div className="pt-3 border-t border-slate-200 dark:border-[#233142] space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Scenario name (e.g. Bull Case)"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                className="flex-1 h-8 px-2.5 text-xs rounded border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118]"
              />
              <button
                type="button"
                onClick={handleSaveScenario}
                className="h-8 px-3 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>

            {companyScenarios.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {companyScenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#0b1118] border border-slate-200 dark:border-[#233142] text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setInputs(sc.inputs);
                        notify(`Loaded scenario "${sc.scenarioName}".`, 'info');
                      }}
                      className="text-left min-w-0 flex-1 hover:text-blue-500"
                    >
                      <div className="font-medium truncate">{sc.scenarioName}</div>
                      <div className="font-mono text-slate-500 dark:text-[#8ea0b5]">
                        {formatUnitMoney(sc.intrinsicValuePerShare, 'INR', 0)}/sh · WACC {sc.wacc.toFixed(1)}%
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDcfScenario(sc.id)}
                      className="p-1 text-slate-400 hover:text-red-500"
                      aria-label="Delete scenario"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Projections, Charts & Sensitivity */}
        <div className="xl:col-span-8 space-y-5">
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                Projected FCFF & Discounted PV (INR Cr)
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={result.projections}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fill: tickFill, fontSize: 10 }} />
                    <YAxis tick={{ fill: tickFill, fontSize: 10 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 10.5 }} />
                    <Bar dataKey="fcff" name="FCFF (Cr)" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                    <Line
                      type="monotone"
                      dataKey="presentValueFcff"
                      name="PV of FCFF (Cr)"
                      stroke="#10b981"
                      strokeWidth={2}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                Enterprise Value to Equity Bridge (INR Cr)
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bridgeData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="name" tick={{ fill: tickFill, fontSize: 9.5 }} />
                    <YAxis tick={{ fill: tickFill, fontSize: 10 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="value" name="INR Cr" radius={[3, 3, 0, 0]}>
                      {bridgeData.map((d, i) => (
                        <Cell key={i} fill={d.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* FCFF Projection Table */}
          <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142]">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Projected Cash Flow Schedule (INR Cr)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0b1118] text-slate-500 dark:text-[#8ea0b5]">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">Metric</th>
                    {result.projections.map((p) => (
                      <th key={p.year} className="text-right px-2.5 py-2 font-mono font-medium">
                        {p.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
                  {[
                    { label: 'Revenue Growth %', fn: (p: typeof result.projections[0]) => `${p.revenueGrowthPct.toFixed(1)}%` },
                    { label: 'Projected Revenue', fn: (p: typeof result.projections[0]) => Math.round(p.revenue).toLocaleString('en-IN') },
                    { label: 'EBIT', fn: (p: typeof result.projections[0]) => Math.round(p.ebit).toLocaleString('en-IN') },
                    { label: 'Less: Tax Expense', fn: (p: typeof result.projections[0]) => Math.round(p.taxExpense).toLocaleString('en-IN') },
                    { label: 'NOPAT', fn: (p: typeof result.projections[0]) => Math.round(p.nopat).toLocaleString('en-IN'), bold: true },
                    { label: 'Plus: D&A', fn: (p: typeof result.projections[0]) => Math.round(p.depreciation).toLocaleString('en-IN') },
                    { label: 'Less: CapEx', fn: (p: typeof result.projections[0]) => Math.round(p.capex).toLocaleString('en-IN') },
                    { label: 'Less: Δ Working Capital', fn: (p: typeof result.projections[0]) => Math.round(p.changeInWorkingCapital).toLocaleString('en-IN') },
                    { label: 'FCFF', fn: (p: typeof result.projections[0]) => Math.round(p.fcff).toLocaleString('en-IN'), bold: true },
                    { label: 'Discount Factor', fn: (p: typeof result.projections[0]) => p.discountFactor.toFixed(3) },
                    { label: 'PV of FCFF', fn: (p: typeof result.projections[0]) => Math.round(p.presentValueFcff).toLocaleString('en-IN'), bold: true },
                  ].map((r) => (
                    <tr key={r.label}>
                      <td className={`px-4 py-2 whitespace-nowrap ${r.bold ? 'font-semibold text-slate-900 dark:text-[#e6edf5]' : 'text-slate-600 dark:text-slate-300'}`}>
                        {r.label}
                      </td>
                      {result.projections.map((p) => (
                        <td
                          key={p.year}
                          className={`text-right px-2.5 py-2 font-mono tabular-nums whitespace-nowrap ${r.bold ? 'font-semibold text-slate-900 dark:text-[#e6edf5]' : 'text-slate-700 dark:text-slate-300'}`}
                        >
                          {r.fn(p)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2D Sensitivity Analysis Table */}
          <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#233142] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Sensitivity Matrix: Intrinsic Value / Share (INR)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                  Rows: WACC (%) · Columns: Terminal Growth Rate g (%)
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-[#8ea0b5]">
                Ref: ₹{company.referenceSharePrice.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0b1118]">
                  <tr>
                    <th className="px-3 py-2 text-left text-slate-500 dark:text-[#8ea0b5] font-medium">
                      WACC \ g
                    </th>
                    {result.sensitivityGrowthAxis.map((g) => (
                      <th key={g} className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-300">
                        {g.toFixed(2)}%
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1a2634]">
                  {result.sensitivityMatrix.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-700 dark:text-slate-200 bg-slate-50/50 dark:bg-[#0b1118]/50">
                        {result.sensitivityWaccAxis[rIdx].toFixed(2)}%
                      </td>
                      {row.map((cell, cIdx) => {
                        const isBase = rIdx === 2 && cIdx === 2;
                        const tone = !cell.valid
                          ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                          : (cell.upsidePct ?? 0) >= 10
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : (cell.upsidePct ?? 0) <= -10
                          ? 'bg-red-500/10 text-red-700 dark:text-red-300'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300';
                        return (
                          <td
                            key={cIdx}
                            className={`px-3 py-2.5 text-right font-mono tabular-nums ${tone} ${
                              isBase ? 'ring-2 ring-inset ring-blue-500 font-bold' : ''
                            }`}
                          >
                            {cell.valid && cell.intrinsicValuePerShare !== null ? (
                              <div>
                                <div>₹{Math.round(cell.intrinsicValuePerShare).toLocaleString('en-IN')}</div>
                                <div className="text-[10px] opacity-80">
                                  {(cell.upsidePct ?? 0) >= 0 ? '+' : ''}
                                  {(cell.upsidePct ?? 0).toFixed(0)}%
                                </div>
                              </div>
                            ) : (
                              'g ≥ WACC'
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <FormulaCard
            title="DCF Formulas & Valuation Methodology"
            items={[
              {
                label: 'FCFF',
                formula: 'EBIT × (1 - Tax Rate) + D&A - CapEx - ΔWC',
                note: 'Measures unlevered free cash flow available to all capital providers.',
              },
              {
                label: 'WACC',
                formula: '(E/V × Ke) + (D/V × Kd × (1 - Tax Rate))',
                note: 'In CAPM mode, Ke = Risk-Free Rate + Beta × Equity Risk Premium.',
              },
              {
                label: 'Terminal Value (Gordon Growth)',
                formula: 'Final FCFF × (1 + g) / (WACC - g)',
                note: 'Strictly guarded so terminal growth (g) cannot equal or exceed WACC.',
              },
              {
                label: 'Enterprise Value',
                formula: 'Σ PV(FCFF_t) + PV(Terminal Value)',
                note: 'Present value of explicit cash flows plus discounted perpetuity value.',
              },
              {
                label: 'Equity Value & Per Share',
                formula: '(EV - Debt + Cash) / Diluted Shares',
                note: 'Converts total firm value into intrinsic fair value per equity share.',
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
