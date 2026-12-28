import { requireFiniteAmount, roundCurrency, sanitizeCategory, sanitizeText } from './hygiene';

export type EntryType = 'INCOME' | 'EXPENSE' | 'RECURRING_TRANSFER';

export const ENTRY_TYPE_LABELS: Record<EntryType, string> = {
  INCOME: 'Income',
  EXPENSE: 'Expense',
  RECURRING_TRANSFER: 'Recurring Transfer',
};

export interface TaxFeePolicy {
  minAmount: number;
  maxAmount: number;
  maxLabelLength: number;
  maxCategoryLength: number;
  incomeTaxRate: number;
  bonusThreshold: number;
  bonusTaxRate: number;
  expenseStandardFeeRate: number;
  expenseLuxuryFeeRate: number;
  expenseEssentialFeeRate: number;
  transferFixedFee: number;
  transferPercentFee: number;
  transferFeeCap: number;
}

export interface AppConfigValues {
  datasetSize: number;
  randomSeed: number;
  defaultFilterCategory: string;
  maxQueryLength: number;
  seedBudgetMs: number;
  queryBudgetMs: number;
  policy: TaxFeePolicy;
}

export const DEFAULT_CONFIG: AppConfigValues = {
  datasetSize: 65000,
  randomSeed: 20261228,
  defaultFilterCategory: 'UTILITIES',
  maxQueryLength: 64,
  seedBudgetMs: 1500,
  queryBudgetMs: 250,
  policy: {
    minAmount: 0.01,
    maxAmount: 1000000.0,
    maxLabelLength: 80,
    maxCategoryLength: 32,
    incomeTaxRate: 0.18,
    bonusThreshold: 5000.0,
    bonusTaxRate: 0.24,
    expenseStandardFeeRate: 0.015,
    expenseLuxuryFeeRate: 0.032,
    expenseEssentialFeeRate: 0.0,
    transferFixedFee: 2.5,
    transferPercentFee: 0.004,
    transferFeeCap: 45.0,
  },
};

export interface LedgerEntry {
  readonly id: number;
  readonly description: string;
  readonly category: string;
  readonly postedDate: string;
  readonly entryType: EntryType;
  readonly grossAmount: number;
  calculateFeeOrTax(): number;
  netImpact(): number;
  ruleSummary(): string;
  ruleTrace(): string[];
  className(): string;
}

export abstract class BaseTransaction implements LedgerEntry {
  readonly id: number;
  readonly description: string;
  readonly category: string;
  readonly postedDate: string;
  readonly grossAmount: number;
  protected readonly policy: TaxFeePolicy;
  abstract readonly entryType: EntryType;

  protected constructor(
    id: number,
    description: string,
    category: string,
    postedDate: string,
    grossAmount: number,
    policy: TaxFeePolicy,
  ) {
    if (id <= 0) {
      throw new Error(`Transaction id must be positive, got: ${id}`);
    }
    this.policy = policy;
    this.id = id;
    this.postedDate = postedDate;
    this.description = sanitizeText(description, policy.maxLabelLength, 'Unnamed Transaction');
    this.category = sanitizeCategory(category, policy.maxCategoryLength);
    this.grossAmount = roundCurrency(
      requireFiniteAmount(grossAmount, policy.minAmount, policy.maxAmount, 'grossAmount'),
    );
  }

  protected abstract isInflow(): boolean;
  abstract calculateFeeOrTax(): number;
  abstract ruleSummary(): string;
  abstract ruleTrace(): string[];
  abstract className(): string;

  netImpact(): number {
    const feeOrTax = this.calculateFeeOrTax();
    const raw = this.isInflow() ? this.grossAmount - feeOrTax : -(this.grossAmount + feeOrTax);
    return roundCurrency(raw);
  }
}

const TAX_EXEMPT_CATEGORIES = new Set(['REFUND', 'GIFT', 'REIMBURSEMENT']);
const ESSENTIAL_CATEGORIES = new Set(['GROCERIES', 'UTILITIES', 'HEALTHCARE', 'RENT']);
const LUXURY_CATEGORIES = new Set(['TRAVEL', 'DINING', 'ENTERTAINMENT']);
const ZERO_FEE_RAILS = new Set(['CASH', 'ACH']);
const ALLOWED_CADENCES = new Set(['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY']);

export class IncomeEntry extends BaseTransaction {
  readonly entryType: EntryType = 'INCOME';
  readonly taxable: boolean;
  readonly bonusEligible: boolean;

  constructor(
    id: number,
    description: string,
    category: string,
    postedDate: string,
    grossAmount: number,
    policy: TaxFeePolicy,
    taxable: boolean,
    bonusEligible: boolean,
  ) {
    super(id, description, category, postedDate, grossAmount, policy);
    this.taxable = taxable;
    this.bonusEligible = bonusEligible;
  }

  protected isInflow(): boolean {
    return true;
  }

  className(): string {
    return 'IncomeEntry';
  }

  effectiveTaxRate(): number {
    if (!this.taxable || TAX_EXEMPT_CATEGORIES.has(this.category)) {
      return 0;
    }
    const elevated =
      (this.bonusEligible || this.category === 'BONUS') &&
      this.grossAmount >= this.policy.bonusThreshold;
    return elevated ? this.policy.bonusTaxRate : this.policy.incomeTaxRate;
  }

  calculateFeeOrTax(): number {
    const rate = this.effectiveTaxRate();
    if (rate === 0) return 0;
    return roundCurrency(this.grossAmount * rate);
  }

  ruleSummary(): string {
    if (!this.taxable || TAX_EXEMPT_CATEGORIES.has(this.category)) {
      return `tax-exempt (${this.category})`;
    }
    const rate = this.effectiveTaxRate();
    const elevated = rate > this.policy.incomeTaxRate + 1e-9;
    return `${elevated ? 'bonus-bracket' : 'standard'} tax ${(rate * 100).toFixed(1)}%`;
  }

  ruleTrace(): string[] {
    const tax = this.calculateFeeOrTax();
    const rate = this.effectiveTaxRate();
    if (!this.taxable || TAX_EXEMPT_CATEGORIES.has(this.category)) {
      return [
        'Dispatch: LedgerEntry -> IncomeEntry.calculateFeeOrTax()',
        `Category '${this.category}' is tax-exempt (or taxable=false)`,
        `Tax = $0.00 -> netImpact = +($${this.grossAmount.toFixed(2)} - $0.00) = $${this.netImpact().toFixed(2)}`,
      ];
    }
    return [
      'Dispatch: LedgerEntry -> IncomeEntry.calculateFeeOrTax()',
      `bonusEligible=${this.bonusEligible}, gross=$${this.grossAmount.toFixed(2)}, threshold=$${this.policy.bonusThreshold.toFixed(2)}`,
      `Rate selected: ${(rate * 100).toFixed(1)}% -> Tax = $${tax.toFixed(2)}`,
      `Template netImpact = +($${this.grossAmount.toFixed(2)} - $${tax.toFixed(2)}) = $${this.netImpact().toFixed(2)}`,
    ];
  }
}

export class ExpenseEntry extends BaseTransaction {
  readonly entryType: EntryType = 'EXPENSE';
  readonly essential: boolean;
  readonly paymentRail: string;

  constructor(
    id: number,
    description: string,
    category: string,
    postedDate: string,
    grossAmount: number,
    policy: TaxFeePolicy,
    essential: boolean,
    paymentRail: string,
  ) {
    super(id, description, category, postedDate, grossAmount, policy);
    this.essential = essential;
    this.paymentRail = sanitizeCategory(paymentRail, 16);
  }

  protected isInflow(): boolean {
    return false;
  }

  className(): string {
    return 'ExpenseEntry';
  }

  effectiveFeeRate(): number {
    if (ZERO_FEE_RAILS.has(this.paymentRail)) {
      return 0;
    }
    if (this.essential || ESSENTIAL_CATEGORIES.has(this.category)) {
      return this.policy.expenseEssentialFeeRate;
    }
    if (LUXURY_CATEGORIES.has(this.category)) {
      return this.policy.expenseLuxuryFeeRate;
    }
    return this.policy.expenseStandardFeeRate;
  }

  calculateFeeOrTax(): number {
    return roundCurrency(this.grossAmount * this.effectiveFeeRate());
  }

  ruleSummary(): string {
    if (ZERO_FEE_RAILS.has(this.paymentRail)) {
      return `rail waived (${this.paymentRail})`;
    }
    if (this.essential || ESSENTIAL_CATEGORIES.has(this.category)) {
      return `essential fee ${(this.policy.expenseEssentialFeeRate * 100).toFixed(1)}%`;
    }
    if (LUXURY_CATEGORIES.has(this.category)) {
      return `luxury fee ${(this.policy.expenseLuxuryFeeRate * 100).toFixed(1)}% (${this.paymentRail})`;
    }
    return `standard fee ${(this.policy.expenseStandardFeeRate * 100).toFixed(1)}% (${this.paymentRail})`;
  }

  ruleTrace(): string[] {
    const fee = this.calculateFeeOrTax();
    const rate = this.effectiveFeeRate();
    return [
      'Dispatch: LedgerEntry -> ExpenseEntry.calculateFeeOrTax()',
      `Category '${this.category}', essential=${this.essential || ESSENTIAL_CATEGORIES.has(this.category)}, rail=${this.paymentRail}`,
      ZERO_FEE_RAILS.has(this.paymentRail)
        ? `Fee waived for ${this.paymentRail} rail -> Fee = $0.00`
        : `Fee rate = ${(rate * 100).toFixed(1)}% -> Fee = $${fee.toFixed(2)}`,
      `Template netImpact = -($${this.grossAmount.toFixed(2)} + $${fee.toFixed(2)}) = $${this.netImpact().toFixed(2)}`,
    ];
  }
}

export class RecurringTransferEntry extends BaseTransaction {
  readonly entryType: EntryType = 'RECURRING_TRANSFER';
  readonly cadence: string;
  readonly destinationAccount: string;
  readonly internalTransfer: boolean;

  constructor(
    id: number,
    description: string,
    category: string,
    postedDate: string,
    grossAmount: number,
    policy: TaxFeePolicy,
    cadence: string,
    destinationAccount: string,
    internalTransfer: boolean,
  ) {
    super(id, description, category, postedDate, grossAmount, policy);
    const cleaned = sanitizeCategory(cadence, 16);
    this.cadence = ALLOWED_CADENCES.has(cleaned) ? cleaned : 'MONTHLY';
    this.destinationAccount = sanitizeText(destinationAccount, 40, 'EXTERNAL_ACCOUNT');
    this.internalTransfer = internalTransfer;
  }

  protected isInflow(): boolean {
    return false;
  }

  className(): string {
    return 'RecurringTransferEntry';
  }

  calculateFeeOrTax(): number {
    if (this.internalTransfer) {
      return 0;
    }
    const rawFee = this.policy.transferFixedFee + this.grossAmount * this.policy.transferPercentFee;
    return roundCurrency(Math.min(rawFee, this.policy.transferFeeCap));
  }

  ruleSummary(): string {
    if (this.internalTransfer) {
      return `${this.cadence.toLowerCase()} internal waived`;
    }
    const uncapped = this.policy.transferFixedFee + this.grossAmount * this.policy.transferPercentFee;
    const capped = uncapped >= this.policy.transferFeeCap - 1e-9;
    return capped
      ? `${this.cadence.toLowerCase()} external capped $${this.policy.transferFeeCap.toFixed(2)}`
      : `${this.cadence.toLowerCase()} external $${this.policy.transferFixedFee.toFixed(2)} + ${(this.policy.transferPercentFee * 100).toFixed(2)}%`;
  }

  ruleTrace(): string[] {
    const fee = this.calculateFeeOrTax();
    if (this.internalTransfer) {
      return [
        'Dispatch: LedgerEntry -> RecurringTransferEntry.calculateFeeOrTax()',
        `Internal transfer (${this.cadence}) -> ${this.destinationAccount}: fee waived`,
        `Template netImpact = -($${this.grossAmount.toFixed(2)} + $0.00) = $${this.netImpact().toFixed(2)}`,
      ];
    }
    const uncapped = this.policy.transferFixedFee + this.grossAmount * this.policy.transferPercentFee;
    return [
      'Dispatch: LedgerEntry -> RecurringTransferEntry.calculateFeeOrTax()',
      `External transfer (${this.cadence}) -> ${this.destinationAccount}`,
      `min($${this.policy.transferFixedFee.toFixed(2)} + $${this.grossAmount.toFixed(2)} * ${(this.policy.transferPercentFee * 100).toFixed(2)}%, $${this.policy.transferFeeCap.toFixed(2)}) = min($${uncapped.toFixed(2)}, $${this.policy.transferFeeCap.toFixed(2)}) = $${fee.toFixed(2)}`,
      `Template netImpact = -($${this.grossAmount.toFixed(2)} + $${fee.toFixed(2)}) = $${this.netImpact().toFixed(2)}`,
    ];
  }
}
