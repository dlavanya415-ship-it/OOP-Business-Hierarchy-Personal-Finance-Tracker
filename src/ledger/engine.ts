import {
  type AppConfigValues,
  ENTRY_TYPE_LABELS,
  type EntryType,
  ExpenseEntry,
  IncomeEntry,
  type LedgerEntry,
  RecurringTransferEntry,
} from './domain';
import { roundCurrency, sanitizeCategory, sanitizeQuery } from './hygiene';

const INCOME_CATEGORIES = ['SALARY', 'CONSULTING', 'BONUS', 'DIVIDEND', 'REFUND'];
const EXPENSE_CATEGORIES = ['GROCERIES', 'UTILITIES', 'HEALTHCARE', 'RENT', 'DINING', 'TRAVEL', 'ENTERTAINMENT', 'SOFTWARE'];
const TRANSFER_CATEGORIES = ['SAVINGS', 'INVESTMENT', 'MORTGAGE', 'EMERGENCY_FUND', 'UTILITIES'];
const PAYMENT_RAILS = ['CARD', 'ACH', 'CASH', 'WIRE', 'DEBIT'];
const CADENCES = ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY'];

const INCOME_DESCRIPTIONS = [
  'Biweekly Payroll Deposit',
  'Architecture Advisory Retainer',
  'Quarterly Performance Bonus',
  'Index Fund Dividend Payout',
  'Vendor Billing Refund',
];
const EXPENSE_DESCRIPTIONS = [
  'Neighborhood Market Groceries',
  'Municipal Electric & Water',
  'Outpatient Clinic Copay',
  'Monthly Apartment Lease',
  'Bistro Team Dinner',
  'Regional Airfare Booking',
  'Concert Ticket Purchase',
  'Annual Cloud IDE License',
];
const TRANSFER_DESTINATIONS = [
  'SAVINGS_VAULT',
  'BROKERAGE_INDEX',
  'ESCROW_MORTGAGE',
  'EMERGENCY_RESERVE',
  'FAMILY_TRUST_EXT',
];

const BASE_UTC = Date.UTC(2026, 0, 1);

/**
 * Deterministic 32-bit PRNG (Mulberry32) used solely for reproducible browser simulation.
 */
function makePrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDateFromDayOffset(offsetDays: number): string {
  const d = new Date(BASE_UTC + offsetDays * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface CategoryAggregate {
  category: string;
  count: number;
  net: number;
}

export interface LedgerSummarySnapshot {
  totalEntries: number;
  matchedEntries: number;
  filterCategory: string;
  filterType: 'ALL' | EntryType;
  searchQuery: string;
  totalGrossIncome: number;
  totalIncomeTax: number;
  totalGrossExpense: number;
  totalExpenseFees: number;
  totalTransferPrincipal: number;
  totalTransferFees: number;
  totalFeesAndTax: number;
  netBalance: number;
  filteredGross: number;
  filteredFeesAndTax: number;
  filteredNetImpact: number;
  typeCounts: Record<EntryType, number>;
  categories: CategoryAggregate[];
  allCategoryNames: string[];
  seedMs: number;
  queryMs: number;
  seedBudgetMs: number;
  queryBudgetMs: number;
  sampleMatches: LedgerEntry[];
}

export class BrowserLedgerEngine {
  readonly config: AppConfigValues;
  private entries: LedgerEntry[] = [];
  private categoryIndex = new Map<string, LedgerEntry[]>();
  private typeIndex = new Map<EntryType, LedgerEntry[]>();
  private fullTotals = {
    grossIncome: 0,
    incomeTax: 0,
    grossExpense: 0,
    expenseFees: 0,
    transferPrincipal: 0,
    transferFees: 0,
    totalFeesAndTax: 0,
    netBalance: 0,
    typeCounts: { INCOME: 0, EXPENSE: 0, RECURRING_TRANSFER: 0 } as Record<EntryType, number>,
    categories: [] as CategoryAggregate[],
    allCategoryNames: [] as string[],
  };
  seedMs = 0;
  queryMs = 0;

  constructor(config: AppConfigValues) {
    this.config = config;
  }

  seedDeterministic(): number {
    const start = performance.now();
    const count = Math.max(1, Math.min(200_000, Math.floor(this.config.datasetSize)));
    const policy = this.config.policy;
    const rand = makePrng(this.config.randomSeed);

    const list: LedgerEntry[] = new Array(count);
    const byCategory = new Map<string, LedgerEntry[]>();
    const byType = new Map<EntryType, LedgerEntry[]>([
      ['INCOME', []],
      ['EXPENSE', []],
      ['RECURRING_TRANSFER', []],
    ]);

    let grossIncome = 0;
    let incomeTax = 0;
    let grossExpense = 0;
    let expenseFees = 0;
    let transferPrincipal = 0;
    let transferFees = 0;
    let totalFeesAndTax = 0;
    let netBalance = 0;

    const categoryNetMap = new Map<string, { count: number; net: number }>();

    for (let i = 0; i < count; i++) {
      const id = i + 1;
      const date = formatDateFromDayOffset(Math.floor(rand() * 365));
      const roll = Math.floor(rand() * 100);
      let entry: LedgerEntry;

      if (roll < 22) {
        const idx = Math.floor(rand() * INCOME_CATEGORIES.length);
        const cat = INCOME_CATEGORIES[idx];
        let amount: number;
        if (cat === 'SALARY') amount = 1800 + rand() * 4200;
        else if (cat === 'BONUS') amount = 3000 + rand() * 9500;
        else if (cat === 'CONSULTING') amount = 650 + rand() * 4500;
        else if (cat === 'DIVIDEND') amount = 45 + rand() * 900;
        else amount = 20 + rand() * 380;

        entry = new IncomeEntry(
          id,
          `${INCOME_DESCRIPTIONS[idx]} #${1000 + Math.floor(rand() * 9000)}`,
          cat,
          date,
          amount,
          policy,
          cat !== 'REFUND',
          cat === 'BONUS' || cat === 'CONSULTING',
        );
      } else if (roll < 82) {
        const idx = Math.floor(rand() * EXPENSE_CATEGORIES.length);
        const cat = EXPENSE_CATEGORIES[idx];
        let amount: number;
        if (cat === 'RENT') amount = 950 + rand() * 1850;
        else if (cat === 'TRAVEL') amount = 140 + rand() * 1400;
        else if (cat === 'UTILITIES') amount = 55 + rand() * 280;
        else if (cat === 'HEALTHCARE') amount = 25 + rand() * 650;
        else amount = 12 + rand() * 320;

        const essential =
          cat === 'GROCERIES' || cat === 'UTILITIES' || cat === 'HEALTHCARE' || cat === 'RENT';
        const rail = PAYMENT_RAILS[Math.floor(rand() * PAYMENT_RAILS.length)];
        entry = new ExpenseEntry(
          id,
          `${EXPENSE_DESCRIPTIONS[idx]} #${100 + Math.floor(rand() * 900)}`,
          cat,
          date,
          amount,
          policy,
          essential,
          rail,
        );
      } else {
        const idx = Math.floor(rand() * TRANSFER_CATEGORIES.length);
        const cat = TRANSFER_CATEGORIES[idx];
        const dest = TRANSFER_DESTINATIONS[idx];
        const internal = idx === 0 || idx === 3;
        const amount = 150 + rand() * 4850;
        const cadence = CADENCES[Math.floor(rand() * CADENCES.length)];
        entry = new RecurringTransferEntry(
          id,
          `Auto Transfer to ${dest}`,
          cat,
          date,
          amount,
          policy,
          cadence,
          dest,
          internal,
        );
      }

      list[i] = entry;

      let catList = byCategory.get(entry.category);
      if (!catList) {
        catList = [];
        byCategory.set(entry.category, catList);
      }
      catList.push(entry);
      byType.get(entry.entryType)!.push(entry);

      // Polymorphic aggregation
      const gross = entry.grossAmount;
      const feeOrTax = entry.calculateFeeOrTax();
      const net = entry.netImpact();
      totalFeesAndTax += feeOrTax;
      netBalance += net;

      const cAgg = categoryNetMap.get(entry.category);
      if (cAgg) {
        cAgg.count += 1;
        cAgg.net += net;
      } else {
        categoryNetMap.set(entry.category, { count: 1, net });
      }

      if (entry.entryType === 'INCOME') {
        grossIncome += gross;
        incomeTax += feeOrTax;
      } else if (entry.entryType === 'EXPENSE') {
        grossExpense += gross;
        expenseFees += feeOrTax;
      } else {
        transferPrincipal += gross;
        transferFees += feeOrTax;
      }
    }

    const categories: CategoryAggregate[] = Array.from(categoryNetMap.entries())
      .map(([category, v]) => ({ category, count: v.count, net: roundCurrency(v.net) }))
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

    const allCategoryNames = categories.map((c) => c.category).sort();

    this.entries = list;
    this.categoryIndex = byCategory;
    this.typeIndex = byType;
    this.fullTotals = {
      grossIncome: roundCurrency(grossIncome),
      incomeTax: roundCurrency(incomeTax),
      grossExpense: roundCurrency(grossExpense),
      expenseFees: roundCurrency(expenseFees),
      transferPrincipal: roundCurrency(transferPrincipal),
      transferFees: roundCurrency(transferFees),
      totalFeesAndTax: roundCurrency(totalFeesAndTax),
      netBalance: roundCurrency(netBalance),
      typeCounts: {
        INCOME: byType.get('INCOME')!.length,
        EXPENSE: byType.get('EXPENSE')!.length,
        RECURRING_TRANSFER: byType.get('RECURRING_TRANSFER')!.length,
      },
      categories,
      allCategoryNames,
    };

    this.seedMs = performance.now() - start;
    return this.seedMs;
  }

  query(
    rawCategory: string,
    filterType: 'ALL' | EntryType,
    rawSearchQuery: string,
    page: number,
    pageSize: number,
  ): { summary: LedgerSummarySnapshot; pageRows: LedgerEntry[]; totalPages: number } {
    const start = performance.now();
    const catFilter = sanitizeCategory(rawCategory || this.config.defaultFilterCategory, this.config.policy.maxCategoryLength);
    const sanitizedQuery = sanitizeQuery(rawSearchQuery, this.config.maxQueryLength);
    const needle = sanitizedQuery.toLowerCase();

    let pool: LedgerEntry[];
    if (catFilter === 'ALL') {
      pool = filterType === 'ALL' ? this.entries : this.typeIndex.get(filterType) ?? [];
    } else {
      pool = this.categoryIndex.get(catFilter) ?? [];
    }

    let filteredGross = 0;
    let filteredFeesAndTax = 0;
    let filteredNetImpact = 0;
    let matchedEntries = 0;

    const safePageSize = Math.max(1, Math.min(100, pageSize));
    const offset = Math.max(0, (page - 1) * safePageSize);
    const pageRows: LedgerEntry[] = [];
    const sampleMatches: LedgerEntry[] = [];

    for (let i = 0; i < pool.length; i++) {
      const entry = pool[i];
      if (filterType !== 'ALL' && entry.entryType !== filterType) {
        continue;
      }
      if (needle) {
        const hit =
          entry.description.toLowerCase().includes(needle) ||
          entry.category.toLowerCase().includes(needle) ||
          entry.ruleSummary().toLowerCase().includes(needle);
        if (!hit) continue;
      }
      if (matchedEntries >= offset && pageRows.length < safePageSize) {
        pageRows.push(entry);
      }
      if (sampleMatches.length < 5) {
        sampleMatches.push(entry);
      }
      matchedEntries++;
      filteredGross += entry.grossAmount;
      filteredFeesAndTax += entry.calculateFeeOrTax();
      filteredNetImpact += entry.netImpact();
    }

    const queryMs = performance.now() - start;
    this.queryMs = queryMs;
    const totalPages = Math.max(1, Math.ceil(matchedEntries / safePageSize));

    return {
      summary: {
        totalEntries: this.entries.length,
        matchedEntries,
        filterCategory: catFilter,
        filterType,
        searchQuery: sanitizedQuery,
        totalGrossIncome: this.fullTotals.grossIncome,
        totalIncomeTax: this.fullTotals.incomeTax,
        totalGrossExpense: this.fullTotals.grossExpense,
        totalExpenseFees: this.fullTotals.expenseFees,
        totalTransferPrincipal: this.fullTotals.transferPrincipal,
        totalTransferFees: this.fullTotals.transferFees,
        totalFeesAndTax: this.fullTotals.totalFeesAndTax,
        netBalance: this.fullTotals.netBalance,
        filteredGross: roundCurrency(filteredGross),
        filteredFeesAndTax: roundCurrency(filteredFeesAndTax),
        filteredNetImpact: roundCurrency(filteredNetImpact),
        typeCounts: this.fullTotals.typeCounts,
        categories: this.fullTotals.categories,
        allCategoryNames: this.fullTotals.allCategoryNames,
        seedMs: this.seedMs,
        queryMs,
        seedBudgetMs: this.config.seedBudgetMs,
        queryBudgetMs: this.config.queryBudgetMs,
        sampleMatches,
      },
      pageRows,
      totalPages,
    };
  }
}

export function formatCliReport(s: LedgerSummarySnapshot): string {
  const fmtMoney = (n: number, pad = 14) =>
    n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).padStart(pad, ' ');
  const fmtInt = (n: number) => n.toLocaleString('en-US');

  const lines = [
    '=== Personal Finance Tracker — Ledger Summary ===',
    `Dataset Size       : ${fmtInt(s.totalEntries)} entries`,
    `Filter Category    : ${s.filterCategory} | Query: "${s.searchQuery}"`,
    `Matched Entries    : ${fmtInt(s.matchedEntries)}`,
    `Entry Breakdown    : Income=${fmtInt(s.typeCounts.INCOME)} | Expense=${fmtInt(s.typeCounts.EXPENSE)} | Recurring Transfer=${fmtInt(s.typeCounts.RECURRING_TRANSFER)}`,
    '-------------------------------------------------',
    `Gross Income       : $${fmtMoney(s.totalGrossIncome)} (Tax: $${fmtMoney(s.totalIncomeTax, 10)})`,
    `Gross Expense      : $${fmtMoney(s.totalGrossExpense)} (Fees: $${fmtMoney(s.totalExpenseFees, 9)})`,
    `Recurring Transfers: $${fmtMoney(s.totalTransferPrincipal)} (Fees: $${fmtMoney(s.totalTransferFees, 9)})`,
    `Total Tax & Fees   : $${fmtMoney(s.totalFeesAndTax)}`,
    `Ledger Net Balance : $${fmtMoney(s.netBalance)}`,
    '-------------------------------------------------',
    `Filtered Gross     : $${fmtMoney(s.filteredGross)}`,
    `Filtered Tax/Fees  : $${fmtMoney(s.filteredFeesAndTax)}`,
    `Filtered Net Impact: $${fmtMoney(s.filteredNetImpact)}`,
    '-------------------------------------------------',
    `Seed Timing (JS)   : ${s.seedMs.toFixed(3)} ms (budget: ${s.seedBudgetMs.toFixed(0)} ms) [${s.seedMs <= s.seedBudgetMs ? 'PASS' : 'EXCEEDED'}]`,
    `Query Timing (JS)  : ${s.queryMs.toFixed(3)} ms (budget: ${s.queryBudgetMs.toFixed(0)} ms) [${s.queryMs <= s.queryBudgetMs ? 'PASS' : 'EXCEEDED'}]`,
  ];

  if (s.sampleMatches.length > 0) {
    lines.push('-------------------------------------------------');
    lines.push('Sample Matched Entries:');
    for (const e of s.sampleMatches) {
      const desc = e.description.length > 30 ? e.description.slice(0, 27) + '...' : e.description;
      lines.push(
        `  #${String(e.id).padStart(5, '0')} | ${ENTRY_TYPE_LABELS[e.entryType].padEnd(18)} | ${e.category.padEnd(13)} | ${desc.padEnd(30)} | gross=${e.grossAmount.toFixed(2).padStart(10)} | fee/tax=${e.calculateFeeOrTax().toFixed(2).padStart(8)} | net=${e.netImpact().toFixed(2).padStart(11)} | ${e.ruleSummary()}`,
      );
    }
  }
  return lines.join('\n');
}
