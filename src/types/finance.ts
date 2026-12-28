export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'AED' | 'CNY';

export type DataClassification =
  | 'Simulated Benchmark'
  | 'Estimated'
  | 'User Entered'
  | 'Uploaded';

export type IndustrySector =
  | 'IT & Software'
  | 'FMCG & Consumer Goods'
  | 'Food Processing & Agri'
  | 'Automobile Manufacturing'
  | 'Electronics Manufacturing'
  | 'Pharmaceuticals'
  | 'Oil & Energy'
  | 'Steel & Industrials'
  | 'International in India';

export type ProductCategory = 'Non-Technical' | 'Technical';

export type TradeBusinessModel =
  | 'Import Raw Materials'
  | 'Import Finished Products'
  | 'Manufacture in India'
  | 'Export Manufactured Products'
  | 'Sell Imported Goods in India'
  | 'Distribute Domestic Goods';

export type DiscountVerdict = 'GREEN' | 'YELLOW' | 'RED';

export type NavModuleId =
  | 'dashboard'
  | 'companies'
  | 'dcf'
  | 'discounts'
  | 'trade'
  | 'simulator'
  | 'analyst'
  | 'data'
  | 'reports';

export interface ProvenanceMeta {
  source: string;
  reportingPeriod: string;
  lastUpdated: string;
  currency: CurrencyCode;
  dataType: DataClassification;
}

export interface PeriodFinancials {
  period: string; // e.g., 'FY26', 'Q4 FY26'
  revenue: number; // INR Crores (canonical scale)
  operatingExpenses: number;
  depreciation: number;
  ebitda: number;
  ebit: number;
  netProfit: number;
  operatingCashFlow: number;
  capex: number;
  freeCashFlow: number;
  totalDebt: number;
  cashAndEquivalents: number;
  workingCapital: number;
}

export interface DCFInputs {
  forecastYears: number; // 3 to 10
  revenueGrowthRates: number[]; // % per year (length up to 10)
  ebitMargin: number; // %
  taxRate: number; // %
  depreciationPct: number; // % of revenue
  capexPct: number; // % of revenue
  workingCapitalPctOfDeltaRev: number; // % of revenue change
  waccMode: 'direct' | 'capm';
  directWacc: number; // %
  riskFreeRate: number; // %
  beta: number;
  equityRiskPremium: number; // %
  costOfDebt: number; // pre-tax %
  equityWeight: number; // % (E/V)
  debtWeight: number; // % (D/V)
  terminalGrowthRate: number; // %
}

export interface CompanyRecord {
  id: string;
  ticker: string;
  name: string;
  industry: IndustrySector;
  country: string;
  isInternational: boolean;
  exchange: string;
  sharesOutstandingCr: number; // Crores of shares
  referenceSharePrice: number; // INR per share
  description: string;
  annual: PeriodFinancials[]; // ordered oldest -> newest
  quarterly: PeriodFinancials[]; // ordered oldest -> newest
  defaultDcf: DCFInputs;
  meta: ProvenanceMeta;
}

export interface SavedDCFScenario {
  id: string;
  companyId: string;
  companyName: string;
  scenarioName: string;
  inputs: DCFInputs;
  enterpriseValueCr: number;
  equityValueCr: number;
  intrinsicValuePerShare: number;
  wacc: number;
  savedAt: string;
}

export interface ProductRecord {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  subCategory: string;
  manufacturer: string;
  originCountry: string;
  currency: CurrencyCode;
  sellingPrice: number; // MRP / Listed price in native currency
  gstRatePct: number; // e.g. 5, 12, 18, 28
  priceIncludesGst: boolean;
  manufacturingCost: number;
  transportationCost: number;
  packagingCost: number;
  importDutyPct: number; // % of manufacturing/procurement cost
  customsExpense: number;
  warehousingCost: number;
  distributionCost: number;
  marketingCost: number;
  fixedCostAllocatedPerUnit: number; // at baseline volume
  baselineUnits: number;
  proposedDiscountPct: number;
  meta: ProvenanceMeta;
}

export interface TradeLaneRecord {
  id: string;
  name: string;
  companyId: string;
  companyName: string;
  productName: string;
  businessModel: TradeBusinessModel;
  originCountry: string;
  destinationCountry: string;
  purchaseCurrency: CurrencyCode;
  exportCurrency: CurrencyCode;
  importPurchasePrice: number; // in purchaseCurrency per unit
  freightCost: number; // in purchaseCurrency per unit
  insuranceCost: number; // in purchaseCurrency per unit
  customsDutyPct: number; // % of CIF
  applicableTaxPct: number; // % IGST / import surcharge (reference tracking)
  portHandling: number; // in INR per unit
  warehousingCost: number; // in INR per unit
  distributorMarginPct: number; // % of domestic selling price
  domesticSellingPriceINR: number; // per unit in INR
  exportSellingPrice: number; // in exportCurrency per unit
  volumeUnits: number;
  meta: ProvenanceMeta;
}

export interface FXRateEntry {
  code: CurrencyCode;
  name: string;
  inrPerUnit: number; // INR value of 1 unit of currency
  source: string;
  asOfDate: string;
  isReference: boolean;
}

export interface SimulatorConfig {
  productName: string;
  baseUnits: number;
  originalPrice: number;
  variableCostPerUnit: number;
  fixedCostTotal: number;
  gstRatePct: number;
  priceIncludesGst: boolean;
  demandLiftByDiscount: Record<number, number>; // e.g. { 5: 6, 10: 14, ... } % lift
  elasticityMode: 'manual' | 'elasticity';
  priceElasticity: number; // e.g. 1.5 (% demand increase per 1% price cut)
}

export interface GlobalFilters {
  industry: IndustrySector | 'All';
  companyId: string | 'All';
  productCategory: ProductCategory | 'All';
  financialYear: string | 'All';
  country: string | 'All';
  displayCurrency: CurrencyCode;
}

export interface AnalystMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  structured?: AnalystStructuredResponse;
  error?: string;
}

export interface AnalystStructuredResponse {
  summary: string;
  facts: string[];
  assumptions: string[];
  estimates: string[];
  interpretation: string;
  dataPointsReferenced: string[];
}
