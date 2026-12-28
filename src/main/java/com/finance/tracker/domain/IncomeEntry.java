package com.finance.tracker.domain;

import com.finance.tracker.util.InputHygiene;

import java.time.LocalDate;
import java.util.Locale;
import java.util.Set;

/**
 * Polymorphic inflow entry applying category-aware and threshold-aware income tax rules.
 */
public final class IncomeEntry extends BaseTransaction {

    private static final Set<String> TAX_EXEMPT_CATEGORIES = Set.of("REFUND", "GIFT", "REIMBURSEMENT");

    private final boolean taxable;
    private final boolean bonusEligible;

    public IncomeEntry(
            long id,
            String description,
            String category,
            LocalDate postedDate,
            double grossAmount,
            TaxFeePolicy policy,
            boolean taxable,
            boolean bonusEligible
    ) {
        super(id, description, category, postedDate, grossAmount, policy);
        this.taxable = taxable;
        this.bonusEligible = bonusEligible;
    }

    public boolean taxable() {
        return taxable;
    }

    public boolean bonusEligible() {
        return bonusEligible;
    }

    @Override
    public EntryType entryType() {
        return EntryType.INCOME;
    }

    @Override
    protected boolean isInflow() {
        return true;
    }

    @Override
    public double calculateFeeOrTax() {
        if (!taxable || TAX_EXEMPT_CATEGORIES.contains(category())) {
            return 0.0;
        }
        double rate = effectiveTaxRate();
        return InputHygiene.roundCurrency(grossAmount() * rate);
    }

    public double effectiveTaxRate() {
        if (!taxable || TAX_EXEMPT_CATEGORIES.contains(category())) {
            return 0.0;
        }
        boolean elevatedBracket = (bonusEligible || "BONUS".equals(category()))
                && grossAmount() >= policy().bonusThreshold();
        return elevatedBracket ? policy().bonusTaxRate() : policy().incomeTaxRate();
    }

    @Override
    public String ruleSummary() {
        if (!taxable || TAX_EXEMPT_CATEGORIES.contains(category())) {
            return "tax-exempt (" + category() + ")";
        }
        double pct = effectiveTaxRate() * 100.0;
        boolean elevated = effectiveTaxRate() > policy().incomeTaxRate() + 1e-9;
        return String.format(
                Locale.ROOT,
                "%s tax %.1f%%",
                elevated ? "bonus-bracket" : "standard",
                pct
        );
    }
}
