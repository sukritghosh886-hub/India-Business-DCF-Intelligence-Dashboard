import React, { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  TrendingUp,
  Percent,
  Globe2,
  SlidersHorizontal,
  Sparkles,
  Database,
  FileDown,
  Sun,
  Moon,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { CurrencyCode, NavModuleId } from '../types/finance.ts';
import { exportFullWorkbook } from '../services/exportImport.ts';

interface NavGroup {
  label: string;
  items: {
    id: NavModuleId;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Research & Valuation',
    items: [
      { id: 'dashboard', title: 'Overview Dashboard', icon: LayoutDashboard },
      { id: 'companies', title: 'Company Financials', icon: Building2 },
      { id: 'dcf', title: 'DCF Valuation', icon: TrendingUp },
    ],
  },
  {
    label: 'Commercial & Trade',
    items: [
      { id: 'discounts', title: 'Discount Analyser', icon: Percent },
      { id: 'simulator', title: 'Strategy Simulator', icon: SlidersHorizontal },
      { id: 'trade', title: 'Import & Export', icon: Globe2 },
    ],
  },
  {
    label: 'Intelligence & Operations',
    items: [
      { id: 'analyst', title: 'AI Analyst', icon: Sparkles },
      { id: 'data', title: 'Data & Uploads', icon: Database },
      { id: 'reports', title: 'Reports Center', icon: FileDown },
    ],
  },
];

const MODULE_TITLES: Record<NavModuleId, string> = {
  dashboard: 'Executive Financial Dashboard',
  companies: 'Company Financial Intelligence',
  dcf: 'Discounted Cash Flow Valuation',
  discounts: 'Product Discount Profitability',
  simulator: 'Discount Strategy Simulator',
  trade: 'Import & Export Trade Analysis',
  analyst: 'AI Financial Analyst',
  data: 'Data Quality, FX & Uploads',
  reports: 'Exportable Financial Reports',
};

const DISPLAY_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP'];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const {
    activeModule,
    setActiveModule,
    theme,
    toggleTheme,
    filters,
    setFilters,
    companies,
    products,
    tradeLanes,
    fxRates,
    notify,
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelectNav = (id: NavModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
  };

  const handleQuickExport = () => {
    exportFullWorkbook(
      companies,
      products,
      tradeLanes,
      fxRates,
      filters.displayCurrency
    );
    notify('Exported full multi-sheet Excel workbook.', 'success');
  };

  return (
    <div className="min-h-screen flex bg-[#f5f7fa] dark:bg-[#0b1118] text-slate-900 dark:text-[#e6edf5]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[252px] shrink-0 flex flex-col border-r border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] transition-transform duration-200 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-[#233142]">
          <button
            type="button"
            onClick={() => handleSelectNav('dashboard')}
            className="text-left whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 dark:text-[#e6edf5]">
              BharatDCF
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded text-slate-500 hover:text-slate-900 dark:text-[#8ea0b5] dark:hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-2 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-[#8ea0b5]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16212e] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Quiet Provenance Footer */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-[#233142] text-[11px] text-slate-500 dark:text-[#8ea0b5] space-y-1">
          <div className="font-medium text-slate-700 dark:text-slate-300">
            Baseline Data Notice
          </div>
          <div>
            Simulated Benchmark · FX Ref Dec 2026
          </div>
          <div>{companies.length} Firms · {products.length} SKUs · {tradeLanes.length} Lanes</div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#233142] bg-white/95 dark:bg-[#111a24]/95 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16212e]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 dark:text-[#8ea0b5] whitespace-nowrap shrink-0">
                India Intelligence
              </span>
              <span
                className="hidden sm:inline text-slate-300 dark:text-slate-600"
                aria-hidden="true"
              >
                /
              </span>
              <h1 className="font-display text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-[#e6edf5] truncate">
                {MODULE_TITLES[activeModule]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Currency Segmented Selector */}
            <div
              className="hidden sm:flex items-center p-0.5 rounded-md border border-slate-200 dark:border-[#233142] bg-slate-100 dark:bg-[#0b1118]"
              role="group"
              aria-label="Display currency"
            >
              {DISPLAY_CURRENCIES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() =>
                    setFilters((f) => ({ ...f, displayCurrency: code }))
                  }
                  className={`px-2 py-1 text-[11px] font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    filters.displayCurrency === code
                      ? 'bg-white dark:bg-[#16212e] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-[#8ea0b5] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-md border border-slate-200 dark:border-[#233142] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16212e] transition-colors shrink-0"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'Research Light' : 'Terminal Dark'} mode`}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {/* Primary Export Action */}
            <button
              type="button"
              onClick={handleQuickExport}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Export Excel</span>
              <span className="md:hidden">Export</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
