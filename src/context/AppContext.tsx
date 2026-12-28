import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type {
  CompanyRecord,
  CurrencyCode,
  DCFInputs,
  FXRateEntry,
  GlobalFilters,
  NavModuleId,
  ProductRecord,
  SavedDCFScenario,
  SimulatorConfig,
  TradeLaneRecord,
} from '../types/finance.ts';
import {
  INITIAL_COMPANIES,
  INITIAL_FX_RATES,
  INITIAL_PRODUCTS,
  INITIAL_SIMULATOR_CONFIG,
  INITIAL_TRADE_LANES,
} from '../data/benchmarkData.ts';

const STORAGE_KEY = 'india_dcf_intelligence_v1';

interface PersistedState {
  theme: 'dark' | 'light';
  companies: CompanyRecord[];
  products: ProductRecord[];
  tradeLanes: TradeLaneRecord[];
  fxRates: FXRateEntry[];
  savedScenarios: SavedDCFScenario[];
  simulatorConfig: SimulatorConfig;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppContextValue {
  activeModule: NavModuleId;
  setActiveModule: (m: NavModuleId) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  companies: CompanyRecord[];
  products: ProductRecord[];
  tradeLanes: TradeLaneRecord[];
  fxRates: FXRateEntry[];
  savedScenarios: SavedDCFScenario[];
  simulatorConfig: SimulatorConfig;
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  resetFilters: () => void;
  selectedCompanyId: string;
  setSelectedCompanyId: (id: string) => void;
  selectedProductId: string;
  setSelectedProductId: (id: string) => void;
  fxShockPct: number;
  setFxShockPct: (val: number) => void;
  addCompany: (c: CompanyRecord) => void;
  updateCompany: (c: CompanyRecord) => void;
  deleteCompany: (id: string) => void;
  addProduct: (p: ProductRecord) => void;
  updateProduct: (p: ProductRecord) => void;
  deleteProduct: (id: string) => void;
  addTradeLane: (t: TradeLaneRecord) => void;
  updateTradeLane: (t: TradeLaneRecord) => void;
  deleteTradeLane: (id: string) => void;
  updateFxRate: (code: CurrencyCode, inrPerUnit: number, source?: string) => void;
  saveDcfScenario: (scenario: SavedDCFScenario) => void;
  deleteDcfScenario: (id: string) => void;
  updateCompanyDcfDefaults: (companyId: string, inputs: DCFInputs) => void;
  setSimulatorConfig: React.Dispatch<React.SetStateAction<SimulatorConfig>>;
  resetAllData: () => void;
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastItem['tone']) => void;
}

const defaultFilters: GlobalFilters = {
  industry: 'All',
  companyId: 'All',
  productCategory: 'All',
  financialYear: 'FY26',
  country: 'All',
  displayCurrency: 'INR',
};

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        companies:
          Array.isArray(parsed.companies) && parsed.companies.length > 0
            ? parsed.companies
            : INITIAL_COMPANIES,
        products:
          Array.isArray(parsed.products) && parsed.products.length > 0
            ? parsed.products
            : INITIAL_PRODUCTS,
        tradeLanes:
          Array.isArray(parsed.tradeLanes) && parsed.tradeLanes.length > 0
            ? parsed.tradeLanes
            : INITIAL_TRADE_LANES,
        fxRates:
          Array.isArray(parsed.fxRates) && parsed.fxRates.length > 0
            ? parsed.fxRates
            : INITIAL_FX_RATES,
        savedScenarios: Array.isArray(parsed.savedScenarios)
          ? parsed.savedScenarios
          : [],
        simulatorConfig: parsed.simulatorConfig ?? INITIAL_SIMULATOR_CONFIG,
      };
    }
  } catch {
    // Fall back to baseline benchmark data
  }
  return {
    theme: 'dark',
    companies: INITIAL_COMPANIES,
    products: INITIAL_PRODUCTS,
    tradeLanes: INITIAL_TRADE_LANES,
    fxRates: INITIAL_FX_RATES,
    savedScenarios: [],
    simulatorConfig: INITIAL_SIMULATOR_CONFIG,
  };
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState<PersistedState>(() => loadInitialState());
  const [activeModule, setActiveModule] = useState<NavModuleId>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>(initial.theme);
  const [companies, setCompanies] = useState<CompanyRecord[]>(initial.companies);
  const [products, setProducts] = useState<ProductRecord[]>(initial.products);
  const [tradeLanes, setTradeLanes] = useState<TradeLaneRecord[]>(
    initial.tradeLanes
  );
  const [fxRates, setFxRates] = useState<FXRateEntry[]>(initial.fxRates);
  const [savedScenarios, setSavedScenarios] = useState<SavedDCFScenario[]>(
    initial.savedScenarios
  );
  const [simulatorConfig, setSimulatorConfig] = useState<SimulatorConfig>(
    initial.simulatorConfig
  );
  const [filters, setFilters] = useState<GlobalFilters>(defaultFilters);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    initial.companies[0]?.id ?? ''
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initial.products[0]?.id ?? ''
  );
  const [fxShockPct, setFxShockPct] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        theme,
        companies,
        products,
        tradeLanes,
        fxRates,
        savedScenarios,
        simulatorConfig,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota warnings
    }
  }, [theme, companies, products, tradeLanes, fxRates, savedScenarios, simulatorConfig]);

  const notify = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(defaultFilters);
  }, []);

  const addCompany = useCallback((c: CompanyRecord) => {
    setCompanies((prev) => [c, ...prev]);
  }, []);

  const updateCompany = useCallback((c: CompanyRecord) => {
    setCompanies((prev) => prev.map((item) => (item.id === c.id ? c : item)));
  }, []);

  const deleteCompany = useCallback((id: string) => {
    setCompanies((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addProduct = useCallback((p: ProductRecord) => {
    setProducts((prev) => [p, ...prev]);
  }, []);

  const updateProduct = useCallback((p: ProductRecord) => {
    setProducts((prev) => prev.map((item) => (item.id === p.id ? p : item)));
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setProducts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addTradeLane = useCallback((t: TradeLaneRecord) => {
    setTradeLanes((prev) => [t, ...prev]);
  }, []);

  const updateTradeLane = useCallback((t: TradeLaneRecord) => {
    setTradeLanes((prev) => prev.map((item) => (item.id === t.id ? t : item)));
  }, []);

  const deleteTradeLane = useCallback((id: string) => {
    setTradeLanes((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const updateFxRate = useCallback(
    (code: CurrencyCode, inrPerUnit: number, source?: string) => {
      if (code === 'INR' || inrPerUnit <= 0) return;
      const today = new Date().toISOString().slice(0, 10);
      setFxRates((prev) =>
        prev.map((r) =>
          r.code === code
            ? {
                ...r,
                inrPerUnit,
                source: source ?? 'Manual Override',
                asOfDate: today,
                isReference: false,
              }
            : r
        )
      );
    },
    []
  );

  const saveDcfScenario = useCallback((scenario: SavedDCFScenario) => {
    setSavedScenarios((prev) => [scenario, ...prev]);
  }, []);

  const deleteDcfScenario = useCallback((id: string) => {
    setSavedScenarios((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const updateCompanyDcfDefaults = useCallback(
    (companyId: string, inputs: DCFInputs) => {
      setCompanies((prev) =>
        prev.map((c) =>
          c.id === companyId ? { ...c, defaultDcf: inputs } : c
        )
      );
    },
    []
  );

  const resetAllData = useCallback(() => {
    setCompanies(INITIAL_COMPANIES);
    setProducts(INITIAL_PRODUCTS);
    setTradeLanes(INITIAL_TRADE_LANES);
    setFxRates(INITIAL_FX_RATES);
    setSavedScenarios([]);
    setSimulatorConfig(INITIAL_SIMULATOR_CONFIG);
    setFilters(defaultFilters);
    setSelectedCompanyId(INITIAL_COMPANIES[0].id);
    setSelectedProductId(INITIAL_PRODUCTS[0].id);
    setFxShockPct(0);
    localStorage.removeItem(STORAGE_KEY);
    notify('Workspace reset to baseline benchmark dataset.', 'success');
  }, [notify]);

  return (
    <AppContext.Provider
      value={{
        activeModule,
        setActiveModule,
        theme,
        toggleTheme,
        companies,
        products,
        tradeLanes,
        fxRates,
        savedScenarios,
        simulatorConfig,
        filters,
        setFilters,
        resetFilters,
        selectedCompanyId,
        setSelectedCompanyId,
        selectedProductId,
        setSelectedProductId,
        fxShockPct,
        setFxShockPct,
        addCompany,
        updateCompany,
        deleteCompany,
        addProduct,
        updateProduct,
        deleteProduct,
        addTradeLane,
        updateTradeLane,
        deleteTradeLane,
        updateFxRate,
        saveDcfScenario,
        deleteDcfScenario,
        updateCompanyDcfDefaults,
        setSimulatorConfig,
        resetAllData,
        toasts,
        notify,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
