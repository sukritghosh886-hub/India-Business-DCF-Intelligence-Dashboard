import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  ComposedChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { RotateCcw, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeCompanyMetrics,
  computeDCF,
  computeProductDiscount,
  computeTradeLane,
  computeDiscountSimulator,
} from '../engine/calculations.ts';
import {
  formatCorporateAmount,
  formatPercent,
} from '../engine/formatters.ts';
import type {
  CurrencyCode,
  IndustrySector,
  ProductCategory,
} from '../types/finance.ts';

const SECTORS: IndustrySector[] = [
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

const FISCAL_YEARS = ['FY22', 'FY23', 'FY24', 'FY25', 'FY26'];

export function DashboardView() {
  const {
    companies,
    products,
    tradeLanes,
    fxRates,
    fxShockPct,
    filters,
    setFilters,
    resetFilters,
    simulatorConfig,
    setActiveModule,
    setSelectedCompanyId,
    theme,
  } = useApp();

  const countries = useMemo(() => {
    const set = new Set<string>();
    companies.forEach((c) => set.add(c.country));
    tradeLanes.forEach((t) => {
      set.add(t.originCountry);
      set.add(t.destinationCountry);
    });
    return Array.from(set).sort();
  }, [companies, tradeLanes]);

  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (filters.industry !== 'All' && c.industry !== filters.industry)
        return false;
      if (filters.companyId !== 'All' && c.id !== filters.companyId)
        return false;
      if (filters.country !== 'All' && c.country !== filters.country)
        return false;
      return true;
    });
  }, [companies, filters]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (
        filters.productCategory !== 'All' &&
        p.category !== filters.productCategory
      )
        return false;
      if (
        filters.country !== 'All' &&
        !p.originCountry.toLowerCase().includes(filters.country.toLowerCase())
      )
        return false;
      if (filters.companyId !== 'All') {
        const comp = companies.find((c) => c.id === filters.companyId);
        if (comp && p.manufacturer !== comp.name) return false;
      }
      return true;
    });
  }, [products, companies, filters]);

  const filteredTrade = useMemo(() => {
    return tradeLanes.filter((t) => {
      if (filters.companyId !== 'All' && t.companyId !== filters.companyId)
        return false;
      if (
        filters.country !== 'All' &&
        t.originCountry !== filters.country &&
        t.destinationCountry !== filters.country
      )
        return false;
      if (filters.industry !== 'All') {
        const comp = companies.find((c) => c.id === t.companyId);
        if (comp && comp.industry !== filters.industry) return false;
      }
      return true;
    });
  }, [tradeLanes, companies, filters]);

  // 10 Executive KPI Aggregates
  const kpis = useMemo(() => {
    let totalRevenue = 0;
    let totalNetProfit = 0;
    let totalEbitda = 0;
    let totalFcf = 0;
    let totalEv = 0;
    let totalEquity = 0;

    for (const c of filteredCompanies) {
      const m = computeCompanyMetrics(c, filters.financialYear);
      totalRevenue += m.latestPeriod.revenue;
      totalNetProfit += m.latestPeriod.netProfit;
      totalEbitda += m.latestPeriod.ebitda;
      totalFcf += m.latestPeriod.freeCashFlow;
      const dcf = computeDCF(c, c.defaultDcf);
      if (dcf.isValid) {
        totalEv += dcf.enterpriseValue;
        totalEquity += dcf.equityValue;
      }
    }

    let sumContribMargin = 0;
    let totalDiscountProfitImpact = 0;
    for (const p of filteredProducts) {
      const a = computeProductDiscount(p);
      sumContribMargin += a.contributionMarginAfterPct;
      totalDiscountProfitImpact += a.profitReductionAmount; // INR (unit*qty)
    }
    const avgContributionMarginPct =
      filteredProducts.length > 0
        ? sumContribMargin / filteredProducts.length
        : 0;

    let totalImportSpendCr = 0;
    let totalExportRevCr = 0;
    for (const t of filteredTrade) {
      const a = computeTradeLane(t, fxRates, fxShockPct);
      totalImportSpendCr += a.totalImportExpenditureINR / 10_000_000;
      totalExportRevCr += a.totalExportRevenueINR / 10_000_000;
    }

    return {
      totalRevenue,
      totalNetProfit,
      totalEbitda,
      totalFcf,
      totalEv,
      totalEquity,
      avgContributionMarginPct,
      totalImportSpendCr,
      totalExportRevCr,
      totalDiscountProfitImpactCr: totalDiscountProfitImpact / 10_000_000,
    };
  }, [filteredCompanies, filteredProducts, filteredTrade, fxRates, fxShockPct, filters.financialYear]);

  // Chart datasets
  const companyComparisonData = useMemo(() => {
    return filteredCompanies.map((c) => {
      const m = computeCompanyMetrics(c, filters.financialYear);
      return {
        id: c.id,
        name: c.ticker,
        fullName: c.name,
        revenue: Math.round(m.latestPeriod.revenue),
        ebitda: Math.round(m.latestPeriod.ebitda),
        fcf: Math.round(m.latestPeriod.freeCashFlow),
        growth: Number(m.revenueGrowthPct.toFixed(1)),
      };
    });
  }, [filteredCompanies, filters.financialYear]);

  const dcfComparisonData = useMemo(() => {
    return filteredCompanies.map((c) => {
      const d = computeDCF(c, c.defaultDcf);
      return {
        name: c.ticker,
        ev: Math.round(d.enterpriseValue),
        equity: Math.round(d.equityValue),
        upside: Number(d.upsideDownsidePct.toFixed(1)),
      };
    });
  }, [filteredCompanies]);

  const aggregatedFcfProjection = useMemo(() => {
    const years = [1, 2, 3, 4, 5];
    return years.map((yr) => {
      let fcff = 0;
      let pvFcff = 0;
      let label = `Y+${yr}`;
      for (const c of filteredCompanies) {
        const d = computeDCF(c, c.defaultDcf);
        const row = d.projections[yr - 1];
        if (row) {
          label = row.label;
          fcff += row.fcff;
          pvFcff += row.presentValueFcff;
        }
      }
      return {
        year: label,
        fcff: Math.round(fcff),
        pvFcff: Math.round(pvFcff),
      };
    });
  }, [filteredCompanies]);

  const productMarginData = useMemo(() => {
    return filteredProducts.slice(0, 12).map((p) => {
      const a = computeProductDiscount(p);
      return {
        name: p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name,
        before: Number(a.contributionMarginBeforePct.toFixed(1)),
        after: Number(a.contributionMarginAfterPct.toFixed(1)),
        maxSafe: Number(a.maxSafeDiscountPct.toFixed(1)),
      };
    });
  }, [filteredProducts]);

  const tradeComparisonData = useMemo(() => {
    return filteredTrade.map((t) => {
      const a = computeTradeLane(t, fxRates, fxShockPct);
      return {
        name: t.name.length > 16 ? `${t.name.slice(0, 15)}…` : t.name,
        importSpendCr: Number((a.totalImportExpenditureINR / 10_000_000).toFixed(1)),
        exportRevCr: Number((a.totalExportRevenueINR / 10_000_000).toFixed(1)),
      };
    });
  }, [filteredTrade, fxRates, fxShockPct]);

  const discountSensitivityData = useMemo(() => {
    return computeDiscountSimulator(simulatorConfig).map((r) => ({
      discount: `${r.discountPct}%`,
      totalProfit: Math.round(r.totalProfit),
      totalContribution: Math.round(r.totalContribution),
    }));
  }, [simulatorConfig]);

  const gridStroke = theme === 'dark' ? '#1e2c3c' : '#e2e8f0';
  const tickFill = theme === 'dark' ? '#8ea0b5' : '#64748b';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#16212e' : '#ffffff',
    border: `1px solid ${theme === 'dark' ? '#233142' : '#dce3ec'}`,
    borderRadius: '6px',
    fontSize: '12px',
    color: theme === 'dark' ? '#e6edf5' : '#0f172a',
  };

  const kpiCards = [
    {
      label: 'Total Revenue',
      value: formatCorporateAmount(kpis.totalRevenue, filters.displayCurrency, fxRates),
      sub: `${filteredCompanies.length} companies · ${filters.financialYear}`,
    },
    {
      label: 'EBITDA',
      value: formatCorporateAmount(kpis.totalEbitda, filters.displayCurrency, fxRates),
      sub: kpis.totalRevenue > 0 ? `${formatPercent((kpis.totalEbitda / kpis.totalRevenue) * 100)} margin` : '—',
    },
    {
      label: 'Net Profit',
      value: formatCorporateAmount(kpis.totalNetProfit, filters.displayCurrency, fxRates),
      sub: kpis.totalRevenue > 0 ? `${formatPercent((kpis.totalNetProfit / kpis.totalRevenue) * 100)} net margin` : '—',
    },
    {
      label: 'Free Cash Flow',
      value: formatCorporateAmount(kpis.totalFcf, filters.displayCurrency, fxRates),
      sub: kpis.totalEbitda > 0 ? `${formatPercent((kpis.totalFcf / kpis.totalEbitda) * 100)} of EBITDA` : '—',
    },
    {
      label: 'DCF Enterprise Value',
      value: formatCorporateAmount(kpis.totalEv, filters.displayCurrency, fxRates),
      sub: 'Sum PV(FCFF) + PV(TV)',
    },
    {
      label: 'DCF Equity Value',
      value: formatCorporateAmount(kpis.totalEquity, filters.displayCurrency, fxRates),
      sub: 'EV − Debt + Cash',
    },
    {
      label: 'Avg Product CM %',
      value: formatPercent(kpis.avgContributionMarginPct, 1),
      sub: `${filteredProducts.length} SKUs post-discount`,
    },
    {
      label: 'Import Expenditure',
      value: formatCorporateAmount(kpis.totalImportSpendCr, filters.displayCurrency, fxRates),
      sub: `FX shock ${fxShockPct >= 0 ? '+' : ''}${fxShockPct}%`,
    },
    {
      label: 'Export Revenue',
      value: formatCorporateAmount(kpis.totalExportRevCr, filters.displayCurrency, fxRates),
      sub: `${filteredTrade.length} trade lanes`,
    },
    {
      label: 'Discount Profit Impact',
      value: formatCorporateAmount(
        -kpis.totalDiscountProfitImpactCr,
        filters.displayCurrency,
        fxRates
      ),
      sub: 'Baseline volume delta',
      negative: kpis.totalDiscountProfitImpactCr > 0,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Intro & Data Provenance Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
        <div className="text-xs text-slate-500 dark:text-[#8ea0b5]">
          Cross-filtered portfolio telemetry ·{' '}
          <span className="text-slate-700 dark:text-slate-300 font-medium">
            Simulated Benchmark Dataset
          </span>{' '}
          · FBIL/RBI FX reference rates (Dec 2026)
        </div>
        <button
          type="button"
          onClick={() => setActiveModule('analyst')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          Ask AI Financial Analyst
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Global Filter Bar */}
      <section className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 items-end">
        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500 dark:text-[#8ea0b5]">
            Industry
          </span>
          <select
            value={filters.industry}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                industry: e.target.value as IndustrySector | 'All',
              }))
            }
            className="w-full h-9 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]"
          >
            <option value="All">All 9 Sectors</option>
            {SECTORS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500 dark:text-[#8ea0b5]">
            Company
          </span>
          <select
            value={filters.companyId}
            onChange={(e) =>
              setFilters((f) => ({ ...f, companyId: e.target.value }))
            }
            className="w-full h-9 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]"
          >
            <option value="All">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500 dark:text-[#8ea0b5]">
            Product Category
          </span>
          <select
            value={filters.productCategory}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                productCategory: e.target.value as ProductCategory | 'All',
              }))
            }
            className="w-full h-9 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]"
          >
            <option value="All">All Categories</option>
            <option value="Non-Technical">Non-Technical</option>
            <option value="Technical">Technical</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500 dark:text-[#8ea0b5]">
            Financial Year
          </span>
          <select
            value={filters.financialYear}
            onChange={(e) =>
              setFilters((f) => ({ ...f, financialYear: e.target.value }))
            }
            className="w-full h-9 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]"
          >
            {FISCAL_YEARS.map((fy) => (
              <option key={fy} value={fy}>
                {fy}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500 dark:text-[#8ea0b5]">
            Country
          </span>
          <select
            value={filters.country}
            onChange={(e) =>
              setFilters((f) => ({ ...f, country: e.target.value }))
            }
            className="w-full h-9 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]"
          >
            <option value="All">All Countries</option>
            {countries.map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500 dark:text-[#8ea0b5]">
            Currency
          </span>
          <select
            value={filters.displayCurrency}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                displayCurrency: e.target.value as CurrencyCode,
              }))
            }
            className="w-full h-9 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]"
          >
            {(['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AED', 'CNY'] as CurrencyCode[]).map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              )
            )}
          </select>
        </label>

        <button
          type="button"
          onClick={resetFilters}
          className="h-9 px-3 rounded-md border border-slate-200 dark:border-[#233142] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16212e] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Filters
        </button>
      </section>

      {/* 10 KPI Grid */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {kpiCards.map((k) => (
          <div
            key={k.label}
            className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col justify-between gap-1.5"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-[#8ea0b5]">
              {k.label}
            </div>
            <div
              className={`font-mono text-lg sm:text-xl font-semibold tabular-nums tracking-tight ${
                k.negative
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-[#e6edf5]'
              }`}
            >
              {k.value}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-[#8ea0b5] truncate">
              {k.sub}
            </div>
          </div>
        ))}
      </section>

      {/* Row 1 Charts: Company Comparison & Revenue Growth */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
                Revenue & EBITDA Comparison
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
                {filters.financialYear} · INR Crores (click bar to inspect company)
              </p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={companyComparisonData}
                onClick={(state) => {
                  const ticker = state?.activeLabel;
                  if (ticker) {
                    const match = companyComparisonData.find((d) => d.name === ticker);
                    if (match) {
                      setSelectedCompanyId(match.id);
                      setActiveModule('companies');
                    }
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={{ fill: tickFill, fontSize: 10 }} />
                <YAxis tick={{ fill: tickFill, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="revenue" name="Revenue (Cr)" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                <Bar dataKey="ebitda" name="EBITDA (Cr)" fill="#10b981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
              YoY Revenue Growth Rate
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              Annual growth trajectory (%) across filtered firms
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={companyComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={{ fill: tickFill, fontSize: 10 }} />
                <YAxis tick={{ fill: tickFill, fontSize: 10 }} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="growth" name="YoY Growth (%)" fill="#6366f1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Row 2 Charts: Cash Flow Projections & DCF Valuation */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
              Aggregated FCFF Projection (5-Year)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              Projected Free Cash Flow to Firm vs. Present Value (INR Cr)
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={aggregatedFcfProjection}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="year" tick={{ fill: tickFill, fontSize: 11 }} />
                <YAxis tick={{ fill: tickFill, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="fcff"
                  name="Nominal FCFF (Cr)"
                  fill="#3b82f6"
                  fillOpacity={0.2}
                  stroke="#3b82f6"
                />
                <Line
                  type="monotone"
                  dataKey="pvFcff"
                  name="PV of FCFF (Cr)"
                  stroke="#10b981"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
              DCF Enterprise vs. Equity Value
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              Intrinsic valuation bridge by company (INR Cr)
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dcfComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={{ fill: tickFill, fontSize: 10 }} />
                <YAxis tick={{ fill: tickFill, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="ev" name="Enterprise Value (Cr)" fill="#0ea5e9" radius={[3, 3, 0, 0]} />
                <Bar dataKey="equity" name="Equity Value (Cr)" fill="#10b981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Row 3 Charts: Product Profitability, Trade Comparison, Discount Sensitivity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
              Product Contribution Margin %
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              Before vs. after proposed discount
            </p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productMarginData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis type="number" tick={{ fill: tickFill, fontSize: 10 }} unit="%" />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={90}
                  tick={{ fill: tickFill, fontSize: 9.5 }}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="before" name="CM Before (%)" fill="#64748b" />
                <Bar dataKey="after" name="CM After (%)" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
              Import Spend vs. Export Revenue
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              Annualized lane exposure (INR Cr)
            </p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tradeComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={{ fill: tickFill, fontSize: 9 }} />
                <YAxis tick={{ fill: tickFill, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 10.5 }} />
                <Bar dataKey="importSpendCr" name="Import Spend (Cr)" fill="#ef4444" radius={[3, 3, 0, 0]} />
                <Bar dataKey="exportRevCr" name="Export Rev (Cr)" fill="#10b981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24]">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
              Discount Sensitivity Curve
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5]">
              {simulatorConfig.productName} (0%–30% tiers)
            </p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={discountSensitivityData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="discount" tick={{ fill: tickFill, fontSize: 10 }} />
                <YAxis tick={{ fill: tickFill, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 10.5 }} />
                <Line
                  type="monotone"
                  dataKey="totalContribution"
                  name="Contribution"
                  stroke="#3b82f6"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="totalProfit"
                  name="Net Profit"
                  stroke="#10b981"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
