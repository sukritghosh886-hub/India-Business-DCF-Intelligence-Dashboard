import { useState } from 'react';
import { Send, Loader2, AlertTriangle, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeCompanyMetrics,
  computeDCF,
  computeProductDiscount,
  computeTradeLane,
  computeDiscountSimulator,
} from '../engine/calculations.ts';
import type {
  AnalystMessage,
  AnalystStructuredResponse,
} from '../types/finance.ts';

const SUGGESTED_QUESTIONS = [
  'Which company has the strongest free cash flow?',
  'Which company has the highest revenue growth?',
  'Which products can safely offer discounts?',
  'Which products will lose money after a 20% discount?',
  'Which imported products have the highest landed cost?',
  'Which companies have high debt compared with their cash flow?',
  'Which discount strategy generates the highest contribution?',
  'Which company appears undervalued according to the DCF model?',
];

export function AnalystView() {
  const {
    companies,
    products,
    tradeLanes,
    fxRates,
    fxShockPct,
    simulatorConfig,
  } = useApp();

  const [messages, setMessages] = useState<AnalystMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);

  const buildSnapshot = () => {
    return {
      datasetNote:
        'All figures below reflect the active in-app workspace (Simulated Benchmark plus any User Entered / Uploaded edits).',
      fxShockPct,
      fxRates: fxRates.map((f) => ({
        code: f.code,
        inrPerUnit: f.inrPerUnit,
        source: f.source,
        asOfDate: f.asOfDate,
      })),
      companies: companies.map((c) => {
        const m = computeCompanyMetrics(c);
        const dcf = computeDCF(c, c.defaultDcf);
        return {
          ticker: c.ticker,
          name: c.name,
          industry: c.industry,
          country: c.country,
          dataType: c.meta.dataType,
          period: m.latestPeriod.period,
          revenueCr: m.latestPeriod.revenue,
          ebitdaCr: m.latestPeriod.ebitda,
          ebitCr: m.latestPeriod.ebit,
          netProfitCr: m.latestPeriod.netProfit,
          fcfCr: m.latestPeriod.freeCashFlow,
          totalDebtCr: m.latestPeriod.totalDebt,
          cashCr: m.latestPeriod.cashAndEquivalents,
          revenueGrowthPct: Number(m.revenueGrowthPct.toFixed(2)),
          netMarginPct: Number(m.netProfitMarginPct.toFixed(2)),
          debtToFcf: m.debtToFcf !== null ? Number(m.debtToFcf.toFixed(2)) : null,
          refSharePriceINR: c.referenceSharePrice,
          dcfAssumptions: {
            waccPct: Number(dcf.wacc.toFixed(2)),
            terminalGrowthPct: dcf.terminalGrowthRate,
            ebitMarginPct: c.defaultDcf.ebitMargin,
            forecastYears: c.defaultDcf.forecastYears,
          },
          dcfOutputs: {
            isValid: dcf.isValid,
            enterpriseValueCr: Math.round(dcf.enterpriseValue),
            equityValueCr: Math.round(dcf.equityValue),
            intrinsicPerShareINR: Number(dcf.intrinsicValuePerShare.toFixed(2)),
            upsideDownsidePct: Number(dcf.upsideDownsidePct.toFixed(1)),
            verdict: dcf.valuationVerdict,
          },
        };
      }),
      products: products.map((p) => {
        const cur = computeProductDiscount(p);
        const at20 = computeProductDiscount(p, 20);
        return {
          sku: p.sku,
          name: p.name,
          category: p.category,
          manufacturer: p.manufacturer,
          sellingPrice: p.sellingPrice,
          gstRatePct: p.gstRatePct,
          proposedDiscountPct: p.proposedDiscountPct,
          variableCost: Number(cur.variableCostPerUnit.toFixed(2)),
          totalCost: Number(cur.totalRelevantCostPerUnit.toFixed(2)),
          maxSafeDiscountPct: Number(cur.maxSafeDiscountPct.toFixed(1)),
          currentVerdict: cur.verdict,
          profitAfterCurrentDiscount: Math.round(cur.totalProfitAfterDiscount),
          requiredVolumeLiftCurrentPct:
            cur.additionalVolumePctRequired !== null
              ? Number(cur.additionalVolumePctRequired.toFixed(1))
              : 'Infeasible',
          at20PctDiscount: {
            cmPerUnit: Number(at20.contributionAfterDiscount.toFixed(2)),
            profitPerUnit: Number(at20.profitAfterDiscountPerUnit.toFixed(2)),
            totalProfit: Math.round(at20.totalProfitAfterDiscount),
            verdict: at20.verdict,
          },
        };
      }),
      tradeLanes: tradeLanes.map((t) => {
        const a = computeTradeLane(t, fxRates, fxShockPct);
        return {
          name: t.name,
          company: t.companyName,
          model: t.businessModel,
          origin: t.originCountry,
          destination: t.destinationCountry,
          purchaseCurrency: t.purchaseCurrency,
          landedCostPerUnitINR: Number(a.landedCostPerUnitINR.toFixed(2)),
          customsDutyPct: t.customsDutyPct,
          domesticMarginPct: Number(a.domesticMarginPct.toFixed(1)),
          exportMarginPct:
            t.exportSellingPrice > 0 ? Number(a.exportMarginPct.toFixed(1)) : null,
        };
      }),
      discountSimulator: {
        product: simulatorConfig.productName,
        baseUnits: simulatorConfig.baseUnits,
        originalPrice: simulatorConfig.originalPrice,
        variableCostPerUnit: simulatorConfig.variableCostPerUnit,
        elasticityMode: simulatorConfig.elasticityMode,
        tiers: computeDiscountSimulator(simulatorConfig).map((r) => ({
          discountPct: r.discountPct,
          strategy: r.strategyBucket,
          cmPerUnit: Number(r.contributionPerUnit.toFixed(2)),
          projectedUnits: r.projectedUnits,
          totalContribution: Math.round(r.totalContribution),
          totalProfit: Math.round(r.totalProfit),
          requiredVolumeLiftPct:
            r.requiredVolumeLiftPct !== null
              ? Number(r.requiredVolumeLiftPct.toFixed(1))
              : 'Infeasible',
          verdict: r.verdict,
          isBestContribution: r.isBestContribution,
        })),
      },
    };
  };

  const askAnalyst = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? question).trim();
    if (!q || loading) return;

    const userMsg: AnalystMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);

    try {
      const resp = await fetch('/api/analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          snapshot: buildSnapshot(),
        }),
      });

      const data = (await resp.json()) as {
        result?: AnalystStructuredResponse;
        error?: string;
      };

      if (!resp.ok || !data.result) {
        throw new Error(data.error || 'AI Analyst could not process this query.');
      }

      const botMsg: AnalystMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.result.summary,
        structured: data.result,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const e = err as Error;
      const errMsg: AnalystMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: '',
        error: e.message || 'Unable to reach AI Financial Analyst.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Grounding Disclaimer */}
      <div className="p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5]">
            Workspace-Grounded Research Analyst
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#8ea0b5]">
            Answers are derived strictly from active in-app datasets and DCF assumptions. Every response separates facts, assumptions, estimates, and AI interpretation.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="h-8 px-3 rounded border border-slate-200 dark:border-[#233142] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#16212e] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear Thread
          </button>
        )}
      </div>

      {/* Suggested Questions Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => askAnalyst(q)}
            className="text-left p-3 rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] hover:border-blue-500/60 hover:bg-blue-50/40 dark:hover:bg-[#16212e] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-60"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="rounded-lg border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] flex flex-col min-h-[380px]">
        <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[560px]">
          {messages.length === 0 && !loading && (
            <div className="py-12 text-center space-y-2">
              <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Select a research prompt above or ask a custom question
              </div>
              <p className="text-xs text-slate-500 dark:text-[#8ea0b5] max-w-md mx-auto">
                The analyst inspects {companies.length} companies, {products.length} products, {tradeLanes.length} trade lanes, and your live simulator settings.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div className="text-[10px] text-slate-400 mb-1">
                {m.role === 'user' ? 'You' : 'AI Financial Analyst'} · {m.timestamp}
              </div>

              {m.role === 'user' ? (
                <div className="max-w-xl px-3.5 py-2.5 rounded-lg bg-blue-600 text-white text-xs leading-relaxed">
                  {m.content}
                </div>
              ) : m.error ? (
                <div className="max-w-2xl p-3.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{m.error}</span>
                </div>
              ) : m.structured ? (
                <div className="w-full max-w-3xl p-4 rounded-lg border border-slate-200 dark:border-[#233142] bg-slate-50/70 dark:bg-[#0b1118] space-y-3 text-xs">
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#e6edf5] leading-snug">
                    {m.structured.summary}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-[#233142]">
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        Workspace Facts
                      </div>
                      <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {m.structured.facts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        Active Assumptions
                      </div>
                      <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {m.structured.assumptions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                        Calculated Estimates
                      </div>
                      <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {m.structured.estimates.map((e, i) => (
                          <li key={i}>{e}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-[#233142] space-y-1">
                    <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      AI Interpretation
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {m.structured.interpretation}
                    </p>
                  </div>

                  {m.structured.dataPointsReferenced.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-[#1a2634] text-[10px] text-slate-500 dark:text-[#8ea0b5]">
                      Referenced: {m.structured.dataPointsReferenced.join(' · ')}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8ea0b5]">
              <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
              Analyzing active workspace data and model outputs…
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAnalyst();
          }}
          className="p-3 border-t border-slate-200 dark:border-[#233142] flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about company FCF, DCF upside, 20% discount impact, landed costs, or debt ratios…"
            className="flex-1 h-10 px-3 text-xs rounded-md border border-slate-200 dark:border-[#233142] bg-slate-50 dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="h-10 px-4 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Analyze
          </button>
        </form>
      </div>
    </div>
  );
}
